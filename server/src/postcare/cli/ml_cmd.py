"""Lệnh `postcare ml …` (F40): dựng dữ liệu, huấn luyện, đánh giá out-of-fold trên tập dev."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Annotated, NoReturn

import typer

from postcare.settings import REPO_ROOT

ml_app = typer.Typer(
    help="Bộ phân loại chuyển động trên điểm mốc (F40): dataset, train, cv-eval. Chỉ tập dev.",
    no_args_is_help=True,
)

DEFAULT_DATASET = REPO_ROOT / "data" / "ml" / "movement-dev.npz"
DEFAULT_OBSERVATIONS = REPO_ROOT / "runs" / "eval-dev-pose"


def _data_dir() -> Path:
    env = os.environ.get("POSTCARE_DATA_DIR")
    return Path(env) if env else REPO_ROOT / "data"


def _fail(message: str, code: int = 1) -> NoReturn:
    typer.echo(message, err=True)
    raise typer.Exit(code)


@ml_app.command("dataset")
def dataset_command(
    observations: Annotated[
        Path, typer.Option(help="Thư mục runs/ có <video_id>/observations.jsonl (eval dev)")
    ] = DEFAULT_OBSERVATIONS,
    out: Annotated[Path, typer.Option(help="File .npz đầu ra")] = DEFAULT_DATASET,
    split: Annotated[str, typer.Option(help="Chỉ chấp nhận dev (F40 R1)")] = "dev",
    manifest: Annotated[Path | None, typer.Option(help="Mặc định <data>/eval/manifest.csv")] = None,
    truth: Annotated[Path | None, typer.Option(help="Mặc định <data>/eval/truth.csv")] = None,
) -> None:
    """Dựng cửa sổ có nhãn từ observations của tập dev (F40 R1–R3)."""
    from postcare.eval.manifest import validate_files
    from postcare.ml.dataset import DatasetError, WindowParams, build_dataset, save_dataset
    from postcare.ml.features import FeatureParams

    data_dir = _data_dir()
    result = validate_files(
        manifest or data_dir / "eval" / "manifest.csv", truth or data_dir / "eval" / "truth.csv"
    )
    if not result.ok:
        _fail("manifest/truth không hợp lệ; chạy `postcare eval check`.")
    if split != "dev":
        _fail(f"F40 chỉ dựng dữ liệu từ tập dev; tập {split} bị cấm (ADR-0008).")
    window = WindowParams()
    try:
        ds = build_dataset(
            result.rows("dev"),
            result.truth,
            observations,
            window,
            FeatureParams(window_s=window.window_s),
        )
    except DatasetError as exc:
        _fail(str(exc))
    if ds.y.size == 0:
        _fail(f"Không có cửa sổ nào: kiểm tra {observations} có observations.jsonl chưa.")
    save_dataset(ds, out)
    if ds.skipped:
        typer.echo(f"Bỏ qua {len(ds.skipped)} video thiếu observations: {', '.join(ds.skipped)}")
    typer.echo(
        f"Đã ghi {out}: {ds.meta['videos']} video, {ds.meta['windows']} cửa sổ, "
        f"{ds.meta['positives']} dương, {len(set(ds.groups.tolist()))} nhóm."
    )


DEFAULT_MODEL = REPO_ROOT / "models" / "movement_clf.joblib"


@ml_app.command("train")
def train_command(
    dataset: Annotated[Path, typer.Option(help="File .npz từ `postcare ml dataset`")] = (
        DEFAULT_DATASET
    ),
    out: Annotated[Path, typer.Option(help="File model (.joblib; metadata .json cạnh bên)")] = (
        DEFAULT_MODEL
    ),
    random_state: Annotated[int, typer.Option(help="Hạt giống cố định (tái lập)")] = 0,
    n_splits: Annotated[int, typer.Option(help="Số fold GroupKFold")] = 5,
) -> None:
    """So sánh LR / RF / HistGradientBoosting bằng PR-AUC out-of-fold; lưu model tốt nhất (R5)."""
    from postcare.ml.dataset import load_dataset
    from postcare.ml.train import save_model, train

    if not dataset.is_file():
        _fail(f"Không thấy {dataset}. Chạy `make ml-dataset` trước.")
    ds = load_dataset(dataset)
    if ds.meta.get("split") != "dev":
        _fail(f"{dataset} không phải dữ liệu tập dev (F40 R1).")
    result = train(ds, random_state=random_state, n_splits=n_splits)
    save_model(result, out)
    cv = result.meta["cv"]["algorithms"]
    typer.echo(
        f"{ds.meta['windows']} cửa sổ ({ds.meta['positives']} dương), "
        f"{result.meta['groups']} nhóm, {n_splits} fold:"
    )
    for name, s in cv.items():
        mark = " ← chọn" if name == result.meta["algorithm"] else ""
        typer.echo(f"  {name:24s} PR-AUC {s['pr_auc']:.4f}  ROC-AUC {s['roc_auc']:.4f}{mark}")
    typer.echo(
        f"Đã ghi {out} và {out.with_suffix('.json').name}; "
        f"ngưỡng F1 cửa sổ {result.meta['window_threshold']:.3f}."
    )


DEFAULT_CV_OUT = REPO_ROOT / "runs" / "ml" / "cv-eval"


@ml_app.command("cv-eval")
def cv_eval_command(
    observations: Annotated[
        Path, typer.Option(help="Thư mục runs/ có <video_id>/observations.jsonl (eval dev)")
    ] = DEFAULT_OBSERVATIONS,
    dataset: Annotated[Path, typer.Option(help="File .npz từ `postcare ml dataset`")] = (
        DEFAULT_DATASET
    ),
    model: Annotated[Path, typer.Option(help="Model từ `postcare ml train`")] = DEFAULT_MODEL,
    out: Annotated[Path, typer.Option(help="Thư mục kết quả (không commit)")] = DEFAULT_CV_OUT,
    threshold: Annotated[
        list[float] | None, typer.Option(help="Ngưỡng cần thử (lặp lại được)")
    ] = None,
    min_duration_s: Annotated[
        list[float] | None, typer.Option(help="min_duration_s cần thử (lặp lại được)")
    ] = None,
    skip_scoring: Annotated[
        bool, typer.Option("--skip-scoring", help="Dùng lại <out>/scored/ đã chấm")
    ] = False,
) -> None:
    """So sánh off / ml / rule_or_ml out-of-fold trên tập dev (F40 R8)."""
    import json

    from postcare.eval.manifest import validate_files
    from postcare.eval.matching import DEFAULT_TOL_AFTER_S, DEFAULT_TOL_BEFORE_S
    from postcare.ml.cv_eval import CvConfig, fold_models, run_configs, score_split
    from postcare.ml.dataset import load_dataset
    from postcare.ml.scorer import ModelLoadError, MovementScorer

    data_dir = _data_dir()
    result = validate_files(data_dir / "eval" / "manifest.csv", data_dir / "eval" / "truth.csv")
    if not result.ok:
        _fail("manifest/truth không hợp lệ; chạy `postcare eval check`.")
    rows = result.rows("dev")
    scored = out / "scored"
    try:
        full = MovementScorer.from_path(model)
    except ModelLoadError as exc:
        _fail(str(exc))
    if not skip_scoring:
        ds = load_dataset(dataset)
        if ds.meta.get("content_sha256") != full.meta["dataset"]["content_sha256"]:
            _fail(f"{dataset} khác dữ liệu đã huấn luyện {model}; chạy lại `make ml-train`.")
        typer.echo("Huấn luyện model từng fold…")
        models = fold_models(ds, full.meta)
        missing = score_split(
            rows,
            observations,
            scored,
            full,
            models,
            on_progress=lambda i, n, v: (
                typer.echo(f"[{i}/{n}] chấm điểm {v}") if i % 20 == 0 else None
            ),
        )
        if missing:
            typer.echo(f"Thiếu observations: {', '.join(missing)}")
    thresholds = threshold or [0.5, 0.6, 0.7, 0.8, 0.9]
    durations = min_duration_s or [0.5]
    configs = [CvConfig("off", "off")]
    for mode in ("ml", "rule_or_ml"):
        for t in thresholds:
            for d in durations:
                configs.append(CvConfig(f"{mode}-t{t:g}-d{d:g}", mode, t, d))
    results = run_configs(
        configs,
        [r for r in rows if (scored / r.video_id / "observations.jsonl").is_file()],
        result.truth_by_video(),
        scored_dir=scored,
        out_dir=out,
        engine_config=REPO_ROOT / "config" / "engine.default.yaml",
        default_camera_config=REPO_ROOT / "config" / "cameras" / "example.yaml",
        cameras_dir=REPO_ROOT / "config" / "cameras",
        data_dir=data_dir,
        tol_before_s=DEFAULT_TOL_BEFORE_S,
        tol_after_s=DEFAULT_TOL_AFTER_S,
        on_progress=lambda name: typer.echo(f"xong cấu hình {name}"),
    )

    def f(x: float | None) -> str:
        return "—" if x is None else f"{x:.3f}"

    typer.echo("cấu hình | TP | FP | FN | P | R | F1 | trễ trung vị (s) | FP A/giờ ADL")
    for r in results:
        m = r.metrics
        typer.echo(
            f"{r.config.name} | {m['tp']} | {m['fp']} | {m['fn']} | {f(m['precision'])} | "
            f"{f(m['recall'])} | {f(m['f1'])} | {f(m['latency_median_s'])} | "
            f"{f(m['adl_abnormal_fp_per_hour'])}"
        )
    report = {
        "model_sha256": full.model_sha256,
        "algorithm": full.meta.get("algorithm"),
        "results": [
            {
                "name": r.config.name,
                "mode": r.config.mode,
                "threshold": r.config.threshold,
                "min_duration_s": r.config.min_duration_s,
                **r.metrics,
            }
            for r in results
        ],
    }
    out.mkdir(parents=True, exist_ok=True)
    with (out / "cv-eval.json").open("w", encoding="utf-8", newline="\n") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    typer.echo(f"Đã ghi {out / 'cv-eval.json'}")
