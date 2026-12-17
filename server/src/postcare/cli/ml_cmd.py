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
