"""Dựng tập cửa sổ có nhãn từ `observations.jsonl` của tập dev (F40 R1–R3; ADR-0011).

- R1: chỉ video `split=dev` thuộc nguồn được phép (`ALLOWED_SOURCES`). Gặp `split=test` → lỗi,
  vì tập test chỉ chạy một lần ở F29 (ADR-0008).
- R2: cửa sổ `window_s`, bước `stride_s`. Dương nếu mốc cuối trong `[start, end + label_tail_s]`
  của một nhãn `ABNORMAL_MOVEMENT`; âm nếu cách mọi vùng dương ít nhất `label_gap_s`; còn lại bỏ.
- R3: `group` = người (nếu biết) hoặc phiên quay, để hai camera của cùng một lượt (URFD cam0/cam1)
  luôn cùng nhóm khi kiểm định chéo.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Sequence
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import NDArray

from postcare.eval.manifest import ManifestRow, TruthRow
from postcare.ml.features import (
    FEATURE_NAMES,
    TS,
    FeatureParams,
    frame_rows,
    window_features,
)
from postcare.replay.fixtures import read_observations
from postcare.schemas.events import EventCode

__all__ = [
    "ALLOWED_SOURCES",
    "Dataset",
    "DatasetError",
    "WindowParams",
    "build_dataset",
    "group_of",
    "load_dataset",
    "save_dataset",
    "window_ends",
    "window_labels",
]

ALLOWED_SOURCES = ("URFD", "GMDCSA24")
"""Nguồn được phép huấn luyện (datasets.md; QA#39). Không gồm Le2i, Pexels, Mixkit."""

TARGET = EventCode.ABNORMAL_MOVEMENT
_EPS = 1e-9


class DatasetError(ValueError):
    """Dữ liệu vào vi phạm R1 (vd. có video tập test)."""


@dataclass(frozen=True)
class WindowParams:
    window_s: float = 1.5
    stride_s: float = 0.25
    label_tail_s: float = 1.0
    label_gap_s: float = 1.0


def group_of(row: ManifestRow) -> str:
    """Nhóm chống rò rỉ (R3): người nếu biết, nếu không thì phiên quay."""
    pid = row.participant_id.strip()
    if pid and pid.lower() != "unknown" and not pid.lower().endswith("-unknown"):
        return f"participant:{pid}"
    return f"session:{row.session_id.strip()}"


def window_ends(first_ts: float, last_ts: float, params: WindowParams) -> NDArray[np.float64]:
    """Mốc cuối các cửa sổ: từ `first_ts + window_s` tới `last_ts`, bước `stride_s`."""
    start = first_ts + params.window_s
    if last_ts + _EPS < start:
        return np.empty(0, dtype=np.float64)
    n = int(np.floor((last_ts - start) / params.stride_s + _EPS)) + 1
    return np.round(start + params.stride_s * np.arange(n), 6)


def window_labels(
    ends: NDArray[np.float64], intervals: Sequence[tuple[float, float]], params: WindowParams
) -> NDArray[np.int8]:
    """1 = dương, 0 = âm, -1 = mập mờ (bỏ)."""
    labels = np.zeros(ends.shape, dtype=np.int8)
    for start, end in intervals:
        hi = end + params.label_tail_s
        pos = (ends >= start - _EPS) & (ends <= hi + _EPS)
        near = (ends > start - params.label_gap_s + _EPS) & (ends < hi + params.label_gap_s - _EPS)
        labels[near & (labels != 1)] = -1
        labels[pos] = 1
    return labels


@dataclass
class Dataset:
    X: NDArray[np.float64]
    y: NDArray[np.int8]
    groups: NDArray[np.str_]
    video_ids: NDArray[np.str_]
    t_end: NDArray[np.float64]
    feature_names: tuple[str, ...] = FEATURE_NAMES
    meta: dict[str, Any] = field(default_factory=dict)
    skipped: list[str] = field(default_factory=list)

    def content_hash(self) -> str:
        h = hashlib.sha256()
        h.update(np.ascontiguousarray(self.X).tobytes())
        h.update(self.y.tobytes())
        for arr in (self.groups, self.video_ids):
            h.update("\n".join(arr.tolist()).encode("utf-8"))
        h.update(self.t_end.tobytes())
        h.update(",".join(self.feature_names).encode("utf-8"))
        return h.hexdigest()


def _sha256_lines(lines: Sequence[str]) -> str:
    return hashlib.sha256("\n".join(lines).encode("utf-8")).hexdigest()


def _check_split(rows: Sequence[ManifestRow], split: str) -> None:
    if split != "dev":
        raise DatasetError(f"chỉ dựng dữ liệu từ tập dev; tập {split} bị cấm (ADR-0008, F40 R1)")
    bad = sorted(r.video_id for r in rows if r.split != "dev")
    if bad:
        raise DatasetError(
            f"có video không thuộc tập dev (vd. test): {', '.join(bad[:5])} (ADR-0008, F40 R1)"
        )


def build_dataset(
    manifest: Sequence[ManifestRow],
    truth: Sequence[TruthRow],
    observations_dir: Path,
    params: WindowParams,
    features: FeatureParams,
    *,
    split: str = "dev",
) -> Dataset:
    """Đọc `<observations_dir>/<video_id>/observations.jsonl` của các video dev được phép."""
    _check_split(manifest, split)
    if abs(features.window_s - params.window_s) > _EPS:
        raise DatasetError("FeatureParams.window_s phải bằng WindowParams.window_s")
    rows = sorted(
        (r for r in manifest if r.source in ALLOWED_SOURCES and _scores_target(r)),
        key=lambda r: r.video_id,
    )
    by_video: dict[str, list[tuple[float, float]]] = {}
    for t in truth:
        if t.event_code == TARGET:
            by_video.setdefault(t.video_id, []).append((t.start_s, t.end_s))

    xs: list[NDArray[np.float64]] = []
    ys: list[NDArray[np.int8]] = []
    groups: list[str] = []
    vids: list[str] = []
    ends_all: list[NDArray[np.float64]] = []
    skipped: list[str] = []
    used: list[str] = []
    for row in rows:
        path = observations_dir / row.video_id / "observations.jsonl"
        if not path.is_file():
            skipped.append(row.video_id)
            continue
        frames = frame_rows(read_observations(path), features)
        if frames.shape[0] == 0:
            skipped.append(row.video_id)
            continue
        ts = frames[:, TS]
        ends = window_ends(float(ts[0]), float(ts[-1]), params)
        labels = window_labels(ends, sorted(by_video.get(row.video_id, [])), params)
        keep = labels >= 0
        ends, labels = ends[keep], labels[keep]
        if ends.size == 0:
            continue
        lo = np.searchsorted(ts, ends - params.window_s + _EPS, side="left")
        hi = np.searchsorted(ts, ends + _EPS, side="right")
        xs.append(
            np.vstack([window_features(frames[a:b], features) for a, b in zip(lo, hi, strict=True)])
        )
        ys.append(labels)
        groups.extend([group_of(row)] * ends.size)
        vids.extend([row.video_id] * ends.size)
        ends_all.append(ends)
        used.append(row.video_id)

    width = len(FEATURE_NAMES)
    ds = Dataset(
        X=np.vstack(xs) if xs else np.empty((0, width), dtype=np.float64),
        y=np.concatenate(ys) if ys else np.empty(0, dtype=np.int8),
        groups=np.array(groups, dtype=np.str_),
        video_ids=np.array(vids, dtype=np.str_),
        t_end=np.concatenate(ends_all) if ends_all else np.empty(0, dtype=np.float64),
        skipped=skipped,
    )
    truth_lines = sorted(
        f"{t.video_id},{t.event_code.value},{t.start_s!r},{t.end_s!r}"
        for t in truth
        if t.event_code == TARGET and t.video_id in set(used)
    )
    ds.meta = {
        "split": "dev",
        "target": TARGET.value,
        "window": asdict(params),
        "features": features.to_dict(),
        "feature_names": list(FEATURE_NAMES),
        "allowed_sources": list(ALLOWED_SOURCES),
        "videos": len(used),
        "videos_sha256": _sha256_lines(used),
        "truth_sha256": _sha256_lines(truth_lines),
        "skipped": skipped,
        "windows": int(ds.y.size),
        "positives": int(ds.y.sum()),
        "content_sha256": ds.content_hash(),
    }
    return ds


def _scores_target(row: ManifestRow) -> bool:
    """Video có chấm `ABNORMAL_MOVEMENT` không (eval_codes trống = mọi mã)."""
    codes = row.eval_codes
    return codes is None or TARGET in codes


def save_dataset(ds: Dataset, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("wb") as f:
        np.savez_compressed(
            f,
            X=ds.X,
            y=ds.y,
            groups=ds.groups,
            video_ids=ds.video_ids,
            t_end=ds.t_end,
            feature_names=np.array(ds.feature_names, dtype=np.str_),
            meta=np.array(json.dumps(ds.meta, sort_keys=True, ensure_ascii=False)),
        )


def load_dataset(path: Path) -> Dataset:
    with np.load(path, allow_pickle=False) as z:
        meta = json.loads(str(z["meta"]))
        return Dataset(
            X=z["X"],
            y=z["y"],
            groups=z["groups"],
            video_ids=z["video_ids"],
            t_end=z["t_end"],
            feature_names=tuple(z["feature_names"].tolist()),
            meta=meta,
            skipped=list(meta.get("skipped", [])),
        )
