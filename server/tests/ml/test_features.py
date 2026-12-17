"""F40 AC2: đặc trưng cửa sổ từ điểm mốc (R4). Thuần numpy, xác định, chịu thiếu điểm mốc."""

import numpy as np
import pytest

from postcare.ml.features import (
    FEATURE_NAMES,
    FeatureParams,
    frame_rows,
    window_features,
)
from postcare.schemas.observation import FrameObservation, PersonPose
from tests.ml.helpers import K, fall, person, sequence, slow_sit, standing

P = FeatureParams()


def _feat(observations: list[FrameObservation], t_end: float | None = None) -> dict[str, float]:
    rows = frame_rows(observations, P)
    ts = rows[:, 0]
    end = ts[-1] if t_end is None else t_end
    sel = rows[(ts > end - P.window_s + 1e-9) & (ts <= end + 1e-9)]
    vec = window_features(sel, P)
    assert vec.shape == (len(FEATURE_NAMES),)
    assert np.all(np.isfinite(vec))
    return dict(zip(FEATURE_NAMES, vec.tolist(), strict=True))


def test_features_scale_invariant() -> None:
    small = _feat(sequence(fall(torso=0.12, hip_y=0.40), 2.0), t_end=1.6)
    large = _feat(sequence(fall(torso=0.18, hip_y=0.40), 2.0), t_end=1.6)
    for name in FEATURE_NAMES:
        assert small[name] == pytest.approx(large[name], rel=1e-6, abs=1e-6), name


def test_fall_gives_fast_drop_and_slow_sit_does_not() -> None:
    f = _feat(sequence(fall(), 2.0), t_end=1.6)
    s = _feat(sequence(slow_sit(), 3.0), t_end=2.5)
    assert f["hip_vy_max"] > 2.5
    assert s["hip_vy_max"] < 0.6
    assert f["angle_change"] > 0.8
    assert s["angle_change"] < 0.2


def test_features_handle_missing_keypoints() -> None:
    no_hips = frozenset({K.LEFT_HIP, K.RIGHT_HIP})

    def pose(t: float) -> list[PersonPose]:
        if 0.5 <= t < 1.0:
            return [person(0.6, 0.45, 0.16, drop=no_hips)]
        if t >= 1.0:
            return []
        return [person(0.6, 0.45, 0.16)]

    obs = sequence(pose, 1.5)
    f = _feat(obs)
    assert f["has_pose"] == 1.0
    assert f["valid_ratio"] == pytest.approx(8 / 22, abs=0.05)
    assert f["lost_at_end"] == 1.0
    # cửa sổ không có người nào: vẫn ra vector hữu hạn, cờ = 0
    empty = _feat(sequence(lambda t: [], 2.0))
    assert empty["has_pose"] == 0.0
    assert empty["has_motion"] == 0.0
    assert empty["lost_tail_frac"] == 1.0
    # cửa sổ rỗng hoàn toàn (không khung nào)
    vec = window_features(np.empty((0, frame_rows([], P).shape[1])), P)
    assert np.all(np.isfinite(vec))


def test_fast_drop_then_lost_feature() -> None:
    lost = _feat(sequence(fall(lost_after=True), 2.0), t_end=1.8)
    assert lost["lost_after_fast_drop"] == 1.0
    assert lost["drop_before_loss"] > 1.5
    # người còn thấy sau khi ngã: không bật cờ "mất người"
    seen = _feat(sequence(fall(), 2.0), t_end=1.8)
    assert seen["lost_after_fast_drop"] == 0.0

    # người đứng yên rồi biến mất (che camera / ra khỏi khung): không bật cờ
    def vanish(t: float) -> list[PersonPose]:
        return [] if t > 1.2 else standing()(t)

    gone = _feat(sequence(vanish, 2.0), t_end=1.8)
    assert gone["lost_at_end"] == 1.0
    assert gone["lost_after_fast_drop"] == 0.0
    # ngồi chậm: không có dấu hiệu hạ nhanh
    sit = _feat(sequence(slow_sit(), 3.0))
    assert sit["lost_after_fast_drop"] == 0.0
    assert sit["drop_before_loss"] == 0.0


def test_largest_person_is_used() -> None:
    def two(t: float) -> list[PersonPose]:
        # người nhỏ (xa) đứng yên, người lớn ngã
        return [person(0.25, 0.30, 0.08), fall(torso=0.16)(t)[0]]

    f = _feat(sequence(two, 2.0), t_end=1.6)
    assert f["hip_vy_max"] > 2.5


def test_features_deterministic() -> None:
    obs = sequence(fall(lost_after=True), 2.5)
    a = window_features(frame_rows(obs, P), P)
    b = window_features(frame_rows(obs, P), P)
    assert a.tobytes() == b.tobytes()
