"""F40 AC5: scorer xác định, replay hai đường cho cùng điểm, thiếu model báo lỗi rõ."""

from pathlib import Path

import pytest

from postcare.ml.scorer import ModelLoadError, MovementScorer, scorer_for
from postcare.ml.train import save_model, train
from postcare.replay.camera_config import load_camera_config
from postcare.replay.fixtures import read_observations
from postcare.replay.runner import replay_observations, replay_video
from postcare.schemas.engine_config import EngineConfig
from postcare.schemas.observation import FrameObservation
from postcare.settings import REPO_ROOT
from tests.engine.builders import CAMERA_ID
from tests.ml.helpers import fall, sequence
from tests.ml.test_train import synthetic
from tests.replay.helpers import DEFAULT_ENGINE, fake_source_and_adapter, write_camera_yaml

FIXTURE = REPO_ROOT / "server" / "tests" / "fixtures" / "gmd_s1_fall12_abnormal_movement.jsonl"


@pytest.fixture(scope="module")
def model_path(tmp_path_factory: pytest.TempPathFactory) -> Path:
    path = tmp_path_factory.mktemp("ml") / "movement_clf.joblib"
    save_model(train(synthetic(), random_state=0, n_splits=4), path)
    return path


def _scores(scorer: MovementScorer, observations: list[FrameObservation]) -> list[float | None]:
    return [scorer.score(o) for o in observations]


def test_scorer_deterministic(model_path: Path) -> None:
    obs = sequence(fall(lost_after=True), 3.0)
    base = MovementScorer.from_path(model_path)
    a = _scores(base.fresh(), obs)
    b = _scores(base.fresh(), obs)
    assert a == b
    window = base.params.window_s
    for o, s in zip(obs, a, strict=True):
        if o.ts_ms / 1000 + 1e-9 < window:
            assert s is None
        else:
            assert s is not None and 0.0 <= s <= 1.0


def test_scorer_restarts_when_time_goes_back(model_path: Path) -> None:
    obs = sequence(fall(), 2.0)
    scorer = MovementScorer.from_path(model_path)
    first = _scores(scorer, obs)
    again = _scores(scorer, obs)  # nguồn phát lại từ đầu (--loop)
    assert first == again


def test_replay_observations_ml_matches_video_path(model_path: Path, tmp_path: Path) -> None:
    observations = [
        o.model_copy(update={"camera_id": CAMERA_ID}) for o in read_observations(FIXTURE)
    ]
    camera = load_camera_config(write_camera_yaml(tmp_path / "cam.yaml"))
    config = camera.engine_config(DEFAULT_ENGINE).with_ml_mode("rule_or_ml")
    base = MovementScorer.from_path(model_path)

    source, adapter = fake_source_and_adapter(observations, size=observations[0].image_size)
    replay_video(source, adapter, camera, config, tmp_path / "video", scorer=base.fresh())
    replay_observations(observations, camera, config, tmp_path / "obs", scorer=base.fresh())

    for name in ("observations.jsonl", "events.jsonl", "frames.jsonl"):
        video_text = (tmp_path / "video" / name).read_text(encoding="utf-8")
        obs_text = (tmp_path / "obs" / name).read_text(encoding="utf-8")
        assert video_text == obs_text, name
    scored = read_observations(tmp_path / "obs" / "observations.jsonl")
    assert any(o.movement_score is not None for o in scored)


def test_off_mode_has_no_scorer_and_no_score_field(tmp_path: Path) -> None:
    config = EngineConfig.load(DEFAULT_ENGINE)
    assert config.abnormal_movement.ml.mode == "off"
    assert scorer_for(config, root=tmp_path) is None


def test_missing_model_file_clear_error(tmp_path: Path) -> None:
    config = EngineConfig.load(DEFAULT_ENGINE).with_ml_mode("ml")
    with pytest.raises(ModelLoadError, match="make ml-train"):
        scorer_for(config, root=tmp_path)
