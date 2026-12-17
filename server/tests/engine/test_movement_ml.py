"""F40 AC4: `ABNORMAL_MOVEMENT` từ điểm của bộ phân loại (R6, R7) và ca âm tính.

Điểm `movement_score` được gắn thẳng vào `FrameObservation` (worker/replay tính bằng
`postcare.ml.scorer`); engine chỉ so với `abnormal_movement.ml` trong cấu hình.
"""

from typing import Any

from postcare.schemas.engine_config import EngineConfig
from postcare.schemas.enums import Priority
from postcare.schemas.observation import FrameObservation
from tests.engine.builders import ROOT, UPRIGHT, PoseSequence, codes, events, run_engine
from tests.engine.test_rules_movement import ABNORMAL, SETTLE_S, cfg, fall

FPS = 15


def ml_cfg(mode: str = "ml", **ml: Any) -> Any:
    return cfg({"abnormal_movement": {"ml": {"mode": mode, **ml}}})


ML = ml_cfg().abnormal_movement.ml
HOLD_S = ML.min_duration_s
HIGH = round(ML.threshold + (1.0 - ML.threshold) / 2, 4)
"""Điểm trên ngưỡng cấu hình (không viết cứng ngưỡng vào test)."""
SPIKE_S = HOLD_S / 2
"""Gai ngắn hơn `min_duration_s`."""


def scored(
    observations: list[FrameObservation], spans: list[tuple[float, float, float]]
) -> list[FrameObservation]:
    """Gắn điểm vào các khung có `ts` trong `[t0, t1)`; khung khác không có điểm."""
    out = []
    for o in observations:
        t = o.ts_ms / 1000
        score = next((s for t0, t1, s in spans if t0 <= t < t1), None)
        out.append(o.model_copy(update={"movement_score": score}) if score is not None else o)
    return out


def upright(seconds: float) -> list[FrameObservation]:
    return PoseSequence(fps=FPS, start=UPRIGHT).hold(seconds=seconds).build()


def abnormal(outs: list[Any]) -> list[Any]:
    return [e for e in events(outs) if e.code.value == ABNORMAL]


def test_default_mode_is_ml_and_rule_tests_turn_it_off() -> None:
    # Người dùng chọn mặc định `ml` (17/12/2026, F40 mục 10); test luật tự tắt nhánh ML.
    default = EngineConfig.load(ROOT / "config" / "engine.default.yaml")
    assert default.abnormal_movement.ml.mode == "ml"
    assert cfg({}).abnormal_movement.ml.mode == "off"


def test_ml_score_held_emits_event() -> None:
    t0 = SETTLE_S
    obs = scored(upright(t0 + 3), [(t0, t0 + 1.0, HIGH)])
    outs = run_engine(obs, ml_cfg())
    found = abnormal(outs)
    assert len(found) == 1
    ev = found[0]
    assert ev.priority == Priority.HIGH
    assert ev.explanation["detector"] == "ml"
    assert ev.explanation["movement_score"] == HIGH
    assert ev.explanation["threshold"] == ML.threshold
    held = ev.detected_at_ms - ev.occurred_at_ms
    assert held >= HOLD_S * 1000
    assert held < HOLD_S * 1000 + 1000 / FPS + 1
    assert abs(ev.occurred_at_ms - t0 * 1000) <= 1000 / FPS


def test_ml_score_short_spike_no_event() -> None:
    t0 = SETTLE_S
    obs = scored(upright(t0 + 3), [(t0, t0 + SPIKE_S, HIGH), (t0 + 1.0, t0 + 1.0 + SPIKE_S, HIGH)])
    assert abnormal(run_engine(obs, ml_cfg())) == []


def test_ml_score_below_threshold_no_event() -> None:
    t0 = SETTLE_S
    below = ML.threshold - 0.05
    obs = scored(upright(t0 + 3), [(t0, t0 + 2.0, below)])
    assert abnormal(run_engine(obs, ml_cfg())) == []


def test_ml_mode_off_ignores_score() -> None:
    t0 = SETTLE_S
    obs = scored(upright(t0 + 3), [(t0, t0 + 2.0, HIGH)])
    assert abnormal(run_engine(obs, ml_cfg("off"))) == []


def test_one_event_per_continuous_high_segment() -> None:
    t0 = SETTLE_S
    obs = scored(upright(t0 + 4), [(t0, t0 + 3.0, HIGH)])
    assert len(abnormal(run_engine(obs, ml_cfg()))) == 1


def test_no_observation_does_not_use_stale_score() -> None:
    t0 = SETTLE_S
    seq = PoseSequence(fps=FPS, start=UPRIGHT).hold(seconds=t0 + SPIKE_S)
    seq.drop_landmarks(seconds=3, mode="missing")
    # điểm cao (ngắn hơn min_duration_s) lúc còn thấy người, rồi mất người và khung không có
    # điểm mới: nếu engine dùng lại điểm cũ thì sẽ đủ min_duration_s trong lúc mất người
    obs = scored(seq.build(), [(t0, t0 + SPIKE_S, HIGH)])
    assert abnormal(run_engine(obs, ml_cfg())) == []


def test_hold_cannot_start_while_not_observed() -> None:
    t0 = SETTLE_S
    seq = PoseSequence(fps=FPS, start=UPRIGHT).hold(seconds=t0)
    seq.drop_landmarks(seconds=3, mode="missing")
    # có điểm nhưng toàn bộ khoảng giữ nằm trong lúc không thấy người
    obs = scored(seq.build(), [(t0 + 0.5, t0 + 2.5, HIGH)])
    assert abnormal(run_engine(obs, ml_cfg())) == []


def test_ml_mode_disables_rule_branch() -> None:
    obs = fall().build()
    assert ABNORMAL in codes(run_engine(obs, ml_cfg("rule_or_ml")))
    assert ABNORMAL not in codes(run_engine(obs, ml_cfg("ml")))


def test_ml_and_rule_share_debounce() -> None:
    base = fall()
    t_fall = SETTLE_S
    obs = scored(base.build(), [(t_fall, t_fall + 2.0, HIGH)])
    outs = run_engine(obs, ml_cfg("rule_or_ml"))
    found = abnormal(outs)
    assert len(found) == 1, codes(outs)


def test_observation_without_score_serializes_without_field() -> None:
    o = upright(0.2)[0]
    assert o.movement_score is None
    assert "movement_score" not in o.model_dump_json()
    with_score = o.model_copy(update={"movement_score": 0.25})
    assert '"movement_score":0.25' in with_score.model_dump_json()
