"""Đánh giá out-of-fold trên tập dev cho các chế độ off / ml / rule_or_ml (F40 R8, AC6).

1. **Chấm điểm out-of-fold:** với mỗi fold của `GroupKFold` (cùng cách gán nhóm như lúc
   huấn luyện, lấy từ metadata model), huấn luyện lại thuật toán đã chọn trên các nhóm khác rồi
   gắn `movement_score` cho video thuộc fold đó. Video không thuộc nhóm huấn luyện nào (vd. clip
   stock, nguồn không được phép huấn luyện) dùng model đầy đủ: model chưa từng thấy video đó.
   Kết quả ghi `<out>/scored/<video_id>/observations.jsonl`.
2. **Chạy engine** trên observation đã chấm điểm cho từng cấu hình (chế độ, ngưỡng) bằng đúng
   đường `postcare eval --from-observations`, rồi chấm theo cách của F16.

Không dùng tập test (ADR-0008).
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import yaml

from postcare.eval.manifest import ManifestRow, TruthRow
from postcare.eval.metrics import code_stats
from postcare.eval.report import VideoResult
from postcare.eval.runner import VideoRun, run_split, score_runs
from postcare.ml.dataset import Dataset, group_of
from postcare.ml.scorer import MovementScorer
from postcare.ml.train import Classifier, make_model
from postcare.replay.fixtures import read_observations
from postcare.replay.writers import JsonlWriter
from postcare.schemas.engine_config import deep_merge
from postcare.schemas.events import EventCode
from postcare.schemas.observation import FrameObservation

__all__ = ["CvConfig", "CvResult", "fold_models", "run_configs", "score_split", "summarize"]

TARGET = EventCode.ABNORMAL_MOVEMENT


@dataclass(frozen=True)
class CvConfig:
    name: str
    mode: str
    threshold: float | None = None
    min_duration_s: float | None = None


@dataclass(frozen=True)
class CvResult:
    config: CvConfig
    metrics: dict[str, Any]


def fold_models(ds: Dataset, meta: dict[str, Any]) -> dict[int, Classifier]:
    """Model của từng fold: thuật toán đã chọn, huấn luyện trên các nhóm ngoài fold."""
    assignment: dict[str, int] = meta["cv"]["group_folds"]
    folds = np.array([assignment[g] for g in ds.groups.tolist()], dtype=np.int64)
    out: dict[int, Classifier] = {}
    for k in sorted(set(assignment.values())):
        model = make_model(meta["algorithm"], int(meta["random_state"]))
        train = folds != k
        model.fit(ds.X[train], ds.y[train])
        out[k] = model
    return out


def score_split(
    rows: Sequence[ManifestRow],
    observations_dir: Path,
    out_dir: Path,
    full: MovementScorer,
    models: dict[int, Classifier],
    on_progress: Callable[[int, int, str], None] | None = None,
) -> list[str]:
    """Gắn điểm out-of-fold cho từng video; trả danh sách video thiếu observation."""
    assignment: dict[str, int] = full.meta["cv"]["group_folds"]
    missing: list[str] = []
    for i, row in enumerate(rows, start=1):
        src = observations_dir / row.video_id / "observations.jsonl"
        if not src.is_file():
            missing.append(row.video_id)
            continue
        fold = assignment.get(group_of(row))
        scorer = full.fresh() if fold is None else MovementScorer(models[fold], full.meta)
        observations: list[FrameObservation] = read_observations(src)
        writer = JsonlWriter(out_dir / row.video_id / "observations.jsonl")
        try:
            for obs in observations:
                writer.write(scorer.annotate(obs))
        finally:
            writer.close()
        if on_progress is not None:
            on_progress(i, len(rows), row.video_id)
    return missing


def _engine_yaml(base: Path, cfg: CvConfig, out_dir: Path) -> Path:
    data = yaml.safe_load(base.read_text(encoding="utf-8"))
    ml: dict[str, Any] = {"mode": cfg.mode}
    if cfg.threshold is not None:
        ml["threshold"] = cfg.threshold
    if cfg.min_duration_s is not None:
        ml["min_duration_s"] = cfg.min_duration_s
    merged = deep_merge(data, {"abnormal_movement": {"ml": ml}})
    path = out_dir / f"engine-{cfg.name}.yaml"
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as f:
        yaml.safe_dump(merged, f, allow_unicode=True, sort_keys=False)
    return path


def summarize(videos: Sequence[VideoResult]) -> dict[str, Any]:
    """P/R/độ trễ của `ABNORMAL_MOVEMENT` và cảnh báo sai mỗi giờ trên clip sinh hoạt (ADL)."""
    stats = next((s for s in code_stats(v.match for v in videos) if s.code == TARGET), None)
    adl = [v for v in videos if not any(t.event_code == TARGET for t in v.truths)]
    adl_hours = sum(v.row.duration_s for v in adl) / 3600
    adl_fp = sum(1 for v in adl for p in v.match.fp if p.code == TARGET)
    all_fp_adl = sum(1 for v in adl for _p in v.match.fp)
    return {
        "videos": len(videos),
        "tp": stats.tp if stats else 0,
        "fp": stats.fp if stats else 0,
        "fn": stats.fn if stats else 0,
        "precision": stats.precision if stats else None,
        "recall": stats.recall if stats else None,
        "f1": stats.f1 if stats else None,
        "latency_median_s": stats.latency_median_s if stats else None,
        "adl_videos": len(adl),
        "adl_hours": round(adl_hours, 4),
        "adl_abnormal_fp": adl_fp,
        "adl_abnormal_fp_per_hour": round(adl_fp / adl_hours, 3) if adl_hours > 0 else None,
        "adl_all_fp_per_hour": round(all_fp_adl / adl_hours, 3) if adl_hours > 0 else None,
    }


def run_configs(
    configs: Sequence[CvConfig],
    rows: Sequence[ManifestRow],
    truth_by_video: dict[str, list[TruthRow]],
    *,
    scored_dir: Path,
    out_dir: Path,
    engine_config: Path,
    default_camera_config: Path,
    cameras_dir: Path,
    data_dir: Path,
    tol_before_s: float,
    tol_after_s: float,
    on_progress: Callable[[str], None] | None = None,
) -> list[CvResult]:
    results: list[CvResult] = []
    for cfg in configs:
        cfg_path = _engine_yaml(engine_config, cfg, out_dir)
        runs = run_split(
            rows,
            runs_dir=out_dir / cfg.name,
            engine_config=cfg_path,
            default_camera_config=default_camera_config,
            cameras_dir=cameras_dir,
            data_dir=data_dir,
            from_observations=scored_dir,
        )
        videos, failures = score_runs(
            runs, truth_by_video, tol_before_s=tol_before_s, tol_after_s=tol_after_s
        )
        metrics = summarize(videos)
        metrics["failures"] = [f[0] for f in failures]
        metrics["config_hash"] = next(
            (r.run["config_hash"] for r in runs if isinstance(r, VideoRun)), None
        )
        results.append(CvResult(cfg, metrics))
        if on_progress is not None:
            on_progress(cfg.name)
    return results
