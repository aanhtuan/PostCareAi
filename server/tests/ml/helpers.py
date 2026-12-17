"""Tiện ích test F40: chuỗi điểm mốc tổng hợp (đứng, ngã, ngồi chậm, mất người). Không có video."""

from __future__ import annotations

import math
from collections.abc import Callable, Sequence
from pathlib import Path

from postcare.eval.manifest import ManifestRow, TruthRow
from postcare.schemas.events import EventCode
from postcare.schemas.observation import FrameObservation, Keypoint, KeypointName, PersonPose

FPS = 15
SIZE = (640, 480)

K = KeypointName


def person(
    hip_x: float,
    hip_y: float,
    torso: float,
    angle_deg: float = 0.0,
    *,
    size: tuple[int, int] = SIZE,
    visibility: float = 0.95,
    drop: frozenset[KeypointName] = frozenset(),
) -> PersonPose:
    """Người tổng hợp; toạ độ theo đơn vị chiều cao ảnh, `angle_deg` = góc thân so với phương đứng.

    0° là đứng thẳng, 90° là nằm ngang. Chân luôn ngược hướng thân.
    """
    w, h = size
    a = math.radians(angle_deg)
    ux, uy = math.sin(a), -math.cos(a)  # hướng từ hông lên vai
    px, py = -uy, ux  # pháp tuyến (trái/phải)

    def at(along: float, side: float) -> tuple[float, float]:
        x = hip_x + torso * (along * ux + side * px)
        y = hip_y + torso * (along * uy + side * py)
        return x, y

    layout: dict[KeypointName, tuple[float, float]] = {
        K.NOSE: at(1.45, 0.0),
        K.LEFT_EYE: at(1.5, 0.05),
        K.RIGHT_EYE: at(1.5, -0.05),
        K.LEFT_EAR: at(1.45, 0.12),
        K.RIGHT_EAR: at(1.45, -0.12),
        K.LEFT_SHOULDER: at(1.0, 0.25),
        K.RIGHT_SHOULDER: at(1.0, -0.25),
        K.LEFT_ELBOW: at(0.55, 0.32),
        K.RIGHT_ELBOW: at(0.55, -0.32),
        K.LEFT_WRIST: at(0.15, 0.34),
        K.RIGHT_WRIST: at(0.15, -0.34),
        K.LEFT_HIP: at(0.0, 0.15),
        K.RIGHT_HIP: at(0.0, -0.15),
        K.LEFT_KNEE: at(-0.9, 0.16),
        K.RIGHT_KNEE: at(-0.9, -0.16),
        K.LEFT_ANKLE: at(-1.8, 0.16),
        K.RIGHT_ANKLE: at(-1.8, -0.16),
        K.LEFT_HEEL: at(-1.85, 0.18),
        K.RIGHT_HEEL: at(-1.85, -0.18),
        K.LEFT_FOOT_INDEX: at(-1.85, 0.05),
        K.RIGHT_FOOT_INDEX: at(-1.85, -0.05),
    }
    kps: dict[KeypointName, Keypoint] = {}
    for name, (xu, yu) in layout.items():
        if name in drop:
            continue
        x = xu * h / w
        if not (0.0 <= x <= 1.0 and 0.0 <= yu <= 1.0):
            raise ValueError(f"{name} ngoài khung: ({x:.3f}, {yu:.3f})")
        kps[name] = Keypoint(x=x, y=yu, visibility=visibility)
    return PersonPose(keypoints=kps)


Pose = Callable[[float], list[PersonPose]]
"""Hàm thời gian (giây) → danh sách người trong khung."""


def sequence(
    pose: Pose, seconds: float, *, fps: int = FPS, size: tuple[int, int] = SIZE
) -> list[FrameObservation]:
    n = round(seconds * fps)
    return [
        FrameObservation(
            camera_id=1,
            frame_index=i,
            ts_ms=round(i * 1000 / fps),
            image_size=size,
            persons=pose(i / fps),
            source_ok=True,
        )
        for i in range(n)
    ]


def _lerp(t: float, t0: float, t1: float, a: float, b: float) -> float:
    if t <= t0:
        return a
    if t >= t1:
        return b
    return a + (b - a) * (t - t0) / (t1 - t0)


def fall(
    *,
    torso: float = 0.16,
    hip_x: float = 0.6,
    hip_y: float = 0.45,
    t_start: float = 1.0,
    duration: float = 0.4,
    lost_after: bool = False,
) -> Pose:
    """Đứng, rồi hạ hông 1,4 thân và xoay thân sang nằm trong `duration` giây."""
    t_end = t_start + duration

    def pose(t: float) -> list[PersonPose]:
        if lost_after and t > t_end:
            return []
        y = _lerp(t, t_start, t_end, hip_y, hip_y + 1.4 * torso)
        a = _lerp(t, t_start, t_end, 0.0, 85.0)
        return [person(hip_x, y, torso, a)]

    return pose


def slow_sit(*, torso: float = 0.16, hip_x: float = 0.6, hip_y: float = 0.45) -> Pose:
    """Ngồi xuống ghế chậm: hông hạ 0,5 thân trong 1,5 giây, thân nghiêng nhẹ."""

    def pose(t: float) -> list[PersonPose]:
        y = _lerp(t, 1.0, 2.5, hip_y, hip_y + 0.5 * torso)
        a = _lerp(t, 1.0, 2.5, 0.0, 15.0)
        return [person(hip_x, y, torso, a)]

    return pose


def standing(*, torso: float = 0.16, hip_x: float = 0.6, hip_y: float = 0.45) -> Pose:
    return lambda t: [person(hip_x, hip_y, torso)]


def write_observations(path: Path, observations: Sequence[FrameObservation]) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as f:
        for obs in observations:
            f.write(obs.model_dump_json() + "\n")
    return path


def mrow(
    video_id: str,
    *,
    split: str = "dev",
    source: str = "GMDCSA24",
    participant_id: str = "gmd-S1",
    session_id: str = "gmd-S1",
    duration_s: float = 6.0,
    notes: str = "",
) -> ManifestRow:
    return ManifestRow(
        video_id=video_id,
        path=f"data/external/{video_id}.mp4",
        split=split,
        participant_id=participant_id,
        session_id=session_id,
        camera_condition="fixed",
        duration_s=duration_s,
        notes=notes,
        source=source,
    )


def trow(video_id: str, start_s: float, end_s: float) -> TruthRow:
    return TruthRow(
        video_id=video_id,
        event_code=EventCode.ABNORMAL_MOVEMENT,
        start_s=start_s,
        end_s=end_s,
        label_source="dataset",
    )
