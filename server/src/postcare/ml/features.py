"""Đặc trưng cửa sổ thời gian từ điểm mốc cơ thể (F40 R4; ADR-0011).

Hai bước, dùng chung cho dựng dữ liệu (`dataset`) và chấm điểm realtime (`scorer`), để replay và
worker ra cùng một số:

1. `frame_row(obs)`: một khung → một hàng số (`ROW_COLUMNS`), lấy người có khung bao lớn nhất
   (giống cách chọn khi hồ sơ không có vùng giường, F38). Toạ độ x đổi sang đơn vị chiều cao ảnh
   để hai trục cùng thước.
2. `window_features(rows)`: các hàng có `ts` trong `(t_end - window_s, t_end]` → vector
   `FEATURE_NAMES`. Mọi đại lượng vị trí chia cho chiều dài thân (trung vị trong cửa sổ), nên bất
   biến theo khoảng cách tới camera. Thiếu điểm mốc không gây lỗi: đặc trưng thiếu = 0 kèm cờ
   `has_pose`/`has_motion`.

Thuần numpy, không đọc đồng hồ, không ngẫu nhiên: cùng đầu vào cho cùng đầu ra.
"""

from __future__ import annotations

import math
from collections.abc import Iterable
from dataclasses import asdict, dataclass

import numpy as np
from numpy.typing import NDArray

from postcare.schemas.observation import FrameObservation, KeypointName, PersonPose

__all__ = [
    "FEATURE_NAMES",
    "ROW_COLUMNS",
    "FeatureParams",
    "frame_row",
    "frame_rows",
    "window_features",
]

FloatArray = NDArray[np.float64]

ROW_COLUMNS = (
    "ts_s",
    "present",  # có ít nhất một người
    "ok",  # người được chọn thấy đủ hai vai + hai hông
    "hip_x",
    "hip_y",
    "sh_x",
    "sh_y",
    "torso",
    "angle_deg",  # góc thân so với phương đứng, 0 = đứng, 90 = nằm ngang
    "box_w",
    "box_h",
    "vis_ratio",
    "head_y",  # NaN nếu không thấy mũi
)
_C = {name: i for i, name in enumerate(ROW_COLUMNS)}
TS, PRESENT, OK = _C["ts_s"], _C["present"], _C["ok"]
HIP_X, HIP_Y, SH_X, SH_Y = _C["hip_x"], _C["hip_y"], _C["sh_x"], _C["sh_y"]
TORSO, ANGLE, BOX_W, BOX_H = _C["torso"], _C["angle_deg"], _C["box_w"], _C["box_h"]
VIS, HEAD_Y = _C["vis_ratio"], _C["head_y"]

FEATURE_NAMES = (
    "has_pose",
    "has_motion",
    "valid_ratio",
    "present_ratio",
    "vis_mean",
    "lost_at_end",
    "lost_tail_frac",
    "hip_vy_max",
    "hip_vy_min",
    "sh_vy_max",
    "hip_ay_max",
    "hip_drop",
    "sh_drop",
    "angle_last",
    "angle_change",
    "angle_range",
    "aspect_last",
    "aspect_change",
    "height_change",
    "displacement_max",
    "head_below_hip_last",
    "drop_before_loss",
    "lost_after_fast_drop",
)

_K = KeypointName
_CORE = (_K.LEFT_SHOULDER, _K.RIGHT_SHOULDER, _K.LEFT_HIP, _K.RIGHT_HIP)


@dataclass(frozen=True)
class FeatureParams:
    """Tham số đặc trưng; lưu vào metadata model để scorer dùng đúng giá trị đã huấn luyện.

    Đây là siêu tham số của model, không phải ngưỡng phát sự kiện của engine (ngưỡng nằm ở
    `abnormal_movement.ml` trong `config/engine.default.yaml`).
    """

    window_s: float = 1.5
    min_visibility: float = 0.5
    """Điểm mốc có visibility thấp hơn coi như không thấy."""
    loss_lookback_s: float = 0.5
    """Khoảng trước khung thấy cuối cùng để tìm cú hạ nhanh trước khi mất người."""
    fast_drop_torso_per_s: float = 1.5
    """Hạ hông nhanh hơn mức này (thân/giây) rồi mất người → cờ `lost_after_fast_drop`."""

    def to_dict(self) -> dict[str, float]:
        return asdict(self)


def _visible(person: PersonPose, min_vis: float) -> dict[KeypointName, tuple[float, float]]:
    return {name: (kp.x, kp.y) for name, kp in person.keypoints.items() if kp.visibility >= min_vis}


def _box_area(points: Iterable[tuple[float, float]]) -> float:
    pts = list(points)
    if not pts:
        return 0.0
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return (max(xs) - min(xs)) * (max(ys) - min(ys))


def frame_row(obs: FrameObservation, params: FeatureParams) -> FloatArray:
    """Một khung → một hàng theo `ROW_COLUMNS`."""
    row = np.zeros(len(ROW_COLUMNS), dtype=np.float64)
    row[TS] = obs.ts_ms / 1000.0
    row[HEAD_Y] = math.nan
    if not obs.persons:
        return row
    row[PRESENT] = 1.0
    w, h = obs.image_size
    sx = w / h  # x chuẩn hóa → đơn vị chiều cao ảnh
    candidates = []
    for p in obs.persons:
        vis = {n: (x * sx, y) for n, (x, y) in _visible(p, params.min_visibility).items()}
        candidates.append((_box_area(vis.values()), vis))
    # người có khung bao lớn nhất; bằng nhau thì người đứng trước trong danh sách (xác định)
    _area, vis = max(candidates, key=lambda c: c[0])
    row[VIS] = len(vis) / len(KeypointName)
    if vis:
        xs = [p[0] for p in vis.values()]
        ys = [p[1] for p in vis.values()]
        row[BOX_W] = max(xs) - min(xs)
        row[BOX_H] = max(ys) - min(ys)
    if _K.NOSE in vis:
        row[HEAD_Y] = vis[_K.NOSE][1]
    if not all(k in vis for k in _CORE):
        return row
    hx = (vis[_K.LEFT_HIP][0] + vis[_K.RIGHT_HIP][0]) / 2
    hy = (vis[_K.LEFT_HIP][1] + vis[_K.RIGHT_HIP][1]) / 2
    shx = (vis[_K.LEFT_SHOULDER][0] + vis[_K.RIGHT_SHOULDER][0]) / 2
    shy = (vis[_K.LEFT_SHOULDER][1] + vis[_K.RIGHT_SHOULDER][1]) / 2
    torso = math.hypot(shx - hx, shy - hy)
    if torso <= 1e-6:
        return row
    row[OK] = 1.0
    row[HIP_X], row[HIP_Y], row[SH_X], row[SH_Y] = hx, hy, shx, shy
    row[TORSO] = torso
    row[ANGLE] = math.degrees(math.atan2(abs(shx - hx), hy - shy))
    return row


def frame_rows(observations: Iterable[FrameObservation], params: FeatureParams) -> FloatArray:
    rows = [frame_row(o, params) for o in observations]
    if not rows:
        return np.empty((0, len(ROW_COLUMNS)), dtype=np.float64)
    return np.vstack(rows)


def _velocity(ts: FloatArray, v: FloatArray) -> tuple[FloatArray, FloatArray]:
    """Vận tốc sai phân giữa các khung hợp lệ liên tiếp; trả (thời điểm giữa, vận tốc)."""
    dt = np.diff(ts)
    keep = dt > 0
    vel = np.diff(v)[keep] / dt[keep]
    mid = ((ts[1:] + ts[:-1]) / 2)[keep]
    return mid, vel


def window_features(rows: FloatArray, params: FeatureParams) -> FloatArray:
    """Các hàng của một cửa sổ (theo thứ tự thời gian) → vector `FEATURE_NAMES`."""
    out = dict.fromkeys(FEATURE_NAMES, 0.0)
    n = rows.shape[0]
    if n == 0:
        out["lost_at_end"] = 1.0
        out["lost_tail_frac"] = 1.0
        return np.array([out[k] for k in FEATURE_NAMES], dtype=np.float64)

    valid = rows[:, OK] > 0.5
    present = rows[:, PRESENT] > 0.5
    out["valid_ratio"] = float(valid.mean())
    out["present_ratio"] = float(present.mean())
    out["vis_mean"] = float(rows[present, VIS].mean()) if present.any() else 0.0
    out["lost_at_end"] = 0.0 if valid[-1] else 1.0
    ts_last = rows[-1, TS]

    if not valid.any():
        out["lost_tail_frac"] = 1.0
        return np.array([out[k] for k in FEATURE_NAMES], dtype=np.float64)

    v = rows[valid]
    out["has_pose"] = 1.0
    out["lost_tail_frac"] = min(1.0, (ts_last - v[-1, TS]) / params.window_s)
    scale = float(np.median(v[:, TORSO]))
    ts = v[:, TS]
    hip_y = v[:, HIP_Y] / scale
    sh_y = v[:, SH_Y] / scale

    first, last = v[0], v[-1]
    out["hip_drop"] = float(hip_y[-1] - hip_y[0])
    out["sh_drop"] = float(sh_y[-1] - sh_y[0])
    out["angle_last"] = float(last[ANGLE] / 90.0)
    out["angle_change"] = float((last[ANGLE] - first[ANGLE]) / 90.0)
    out["angle_range"] = float((v[:, ANGLE].max() - v[:, ANGLE].min()) / 90.0)
    aspect = v[:, BOX_W] / np.maximum(v[:, BOX_H], 1e-6)
    out["aspect_last"] = float(aspect[-1])
    out["aspect_change"] = float(aspect[-1] - aspect[0])
    out["height_change"] = float((last[BOX_H] - first[BOX_H]) / scale)
    dx = (v[:, HIP_X] - first[HIP_X]) / scale
    dy = hip_y - hip_y[0]
    out["displacement_max"] = float(np.sqrt(dx * dx + dy * dy).max())
    head = last[HEAD_Y] if not math.isnan(last[HEAD_Y]) else last[SH_Y]
    out["head_below_hip_last"] = float((head - last[HIP_Y]) / scale)

    if v.shape[0] >= 2:
        mid, hip_v = _velocity(ts, hip_y)
        _, sh_v = _velocity(ts, sh_y)
        if hip_v.size:
            out["has_motion"] = 1.0
            out["hip_vy_max"] = float(hip_v.max())
            out["hip_vy_min"] = float(hip_v.min())
            out["sh_vy_max"] = float(sh_v.max())
            if hip_v.size >= 2:
                _, hip_a = _velocity(mid, hip_v)
                if hip_a.size:
                    out["hip_ay_max"] = float(np.abs(hip_a).max())
            if out["lost_at_end"] > 0.5:
                recent = mid >= ts[-1] - params.loss_lookback_s
                if recent.any():
                    drop = float(max(0.0, hip_v[recent].max()))
                    out["drop_before_loss"] = drop
                    if drop >= params.fast_drop_torso_per_s:
                        out["lost_after_fast_drop"] = 1.0

    return np.array([out[k] for k in FEATURE_NAMES], dtype=np.float64)
