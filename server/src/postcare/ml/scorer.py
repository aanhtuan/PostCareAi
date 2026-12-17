"""Chấm điểm chuyển động bất thường cho từng khung (F40 R6, AC5; ADR-0011).

`MovementScorer` giữ bộ đệm các hàng điểm mốc (`features.frame_row`) trong `window_s` gần nhất của
một camera và gắn `movement_score` vào `FrameObservation` trước khi đưa vào engine. Worker, replay
video và replay từ observations đều đi qua cùng `annotate`, nên cùng chuỗi khung cho cùng điểm.

Điểm chỉ có khi đã đủ một cửa sổ kể từ khung đầu (giống cách dựng dữ liệu huấn luyện); làm tròn
4 chữ số để JSONL ổn định giữa các lần chạy.
"""

from __future__ import annotations

from collections import deque
from pathlib import Path
from typing import Any

import numpy as np
from threadpoolctl import ThreadpoolController

from postcare.ml.features import FeatureParams, frame_row, window_features
from postcare.ml.train import Classifier, ModelLoadError, load_model
from postcare.schemas.engine_config import EngineConfig
from postcare.schemas.observation import FrameObservation
from postcare.settings import REPO_ROOT

__all__ = ["ML_MODES", "ModelLoadError", "MovementScorer", "scorer_for"]

ML_MODES = ("off", "ml", "rule_or_ml")
_EPS = 1e-9
_DIGITS = 4
_THREADS = ThreadpoolController()
"""Dự đoán một dòng mỗi khung: chạy 1 luồng OpenMP. Đa luồng cho dòng đơn chỉ tốn chi phí đồng bộ
và tranh CPU với MediaPipe (đo F40: CPU 330 %, FPS giảm 17 % khi để mặc định)."""


class MovementScorer:
    def __init__(self, model: Classifier, meta: dict[str, Any]) -> None:
        self._model = model
        self.meta = meta
        self.params = FeatureParams(**meta.get("features", {}))
        self._rows: deque[np.ndarray] = deque()
        self._first_ts: float | None = None

    @classmethod
    def from_path(cls, path: Path) -> MovementScorer:
        model, meta = load_model(path)
        return cls(model, meta)

    @property
    def model_sha256(self) -> str | None:
        value = self.meta.get("model_sha256")
        return value if isinstance(value, str) else None

    def fresh(self) -> MovementScorer:
        """Scorer mới (bộ đệm rỗng) dùng chung model đã nạp: một scorer cho mỗi camera/video."""
        return MovementScorer(self._model, self.meta)

    def reset(self) -> None:
        self._rows.clear()
        self._first_ts = None

    def score(self, obs: FrameObservation) -> float | None:
        row = frame_row(obs, self.params)
        ts = float(row[0])
        if self._rows and ts <= float(self._rows[-1][0]):
            # thời gian lùi (nguồn mới / lặp video): bắt đầu lại bộ đệm
            self.reset()
        if self._first_ts is None:
            self._first_ts = ts
        self._rows.append(row)
        lo = ts - self.params.window_s + _EPS
        while self._rows and float(self._rows[0][0]) < lo:
            self._rows.popleft()
        if ts - self._first_ts + _EPS < self.params.window_s:
            return None
        features = window_features(np.vstack(self._rows), self.params)
        with _THREADS.limit(limits=1, user_api="openmp"):
            p = float(self._model.predict_proba(features[np.newaxis, :])[0, 1])
        return round(min(1.0, max(0.0, p)), _DIGITS)

    def annotate(self, obs: FrameObservation) -> FrameObservation:
        """Gắn điểm của chính khung này (ghi đè điểm cũ nếu observation đã có)."""
        return obs.model_copy(update={"movement_score": self.score(obs)})


def scorer_for(config: EngineConfig, root: Path = REPO_ROOT) -> MovementScorer | None:
    """Scorer theo cấu hình: `mode = off` → None; thiếu model → `ModelLoadError` (không âm thầm)."""
    ml = config.abnormal_movement.ml
    if ml.mode == "off":
        return None
    path = Path(ml.model_path)
    if not path.is_absolute():
        path = root / path
    return MovementScorer.from_path(path)
