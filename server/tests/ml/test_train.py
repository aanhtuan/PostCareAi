"""F40 AC3: huấn luyện bằng kiểm định chéo theo nhóm, lưu model + metadata (R5)."""

import json
from pathlib import Path

import numpy as np
import pytest

from postcare.ml.dataset import Dataset
from postcare.ml.features import FEATURE_NAMES
from postcare.ml.train import ALGORITHMS, ModelLoadError, load_model, save_model, train


def synthetic(n_groups: int = 12, per_group: int = 60, seed: int = 0) -> Dataset:
    rng = np.random.default_rng(seed)
    n = n_groups * per_group
    x = rng.normal(size=(n, len(FEATURE_NAMES)))
    logit = 2.5 * x[:, 7] + 1.5 * x[:, 22] - 2.0
    y = (rng.random(n) < 1 / (1 + np.exp(-logit))).astype(np.int8)
    groups = np.array([f"session:g{i // per_group:02d}" for i in range(n)], dtype=np.str_)
    ds = Dataset(
        X=x,
        y=y,
        groups=groups,
        video_ids=np.array([f"v{i // 20:03d}" for i in range(n)], dtype=np.str_),
        t_end=np.tile(np.arange(20) * 0.25 + 1.5, n // 20),
    )
    ds.meta = {
        "window": {"window_s": 1.5, "stride_s": 0.25, "label_tail_s": 1.0, "label_gap_s": 1.0},
        "features": {"window_s": 1.5},
        "videos_sha256": "v" * 64,
        "truth_sha256": "t" * 64,
        "content_sha256": ds.content_hash(),
    }
    return ds


def test_compares_at_least_three_algorithms() -> None:
    assert {"logreg", "random_forest", "hist_gradient_boosting"} <= set(ALGORITHMS)
    result = train(synthetic(), random_state=0, n_splits=4)
    assert set(result.meta["cv"]["algorithms"]) == set(ALGORITHMS)
    for scores in result.meta["cv"]["algorithms"].values():
        assert 0.0 <= scores["pr_auc"] <= 1.0
    best = result.meta["algorithm"]
    best_auc = result.meta["cv"]["algorithms"][best]["pr_auc"]
    assert best_auc == max(s["pr_auc"] for s in result.meta["cv"]["algorithms"].values())


def test_folds_never_split_a_group() -> None:
    result = train(synthetic(), random_state=0, n_splits=4)
    folds = result.meta["cv"]["group_folds"]
    assert len(folds) == 12
    assert set(folds.values()) == {0, 1, 2, 3}


def test_train_reproducible_on_synthetic() -> None:
    ds = synthetic()
    a = train(ds, random_state=7, n_splits=4)
    b = train(ds, random_state=7, n_splits=4)
    assert a.meta == b.meta
    pa = a.model.predict_proba(ds.X)[:, 1]
    pb = b.model.predict_proba(ds.X)[:, 1]
    assert pa.tobytes() == pb.tobytes()
    assert a.oof.tobytes() == b.oof.tobytes()


def test_metadata_has_feature_order_and_hashes(tmp_path: Path) -> None:
    import sklearn

    ds = synthetic()
    result = train(ds, random_state=0, n_splits=4)
    path = tmp_path / "movement_clf.joblib"
    save_model(result, path)
    meta = json.loads(path.with_suffix(".json").read_text(encoding="utf-8"))
    assert meta["feature_names"] == list(FEATURE_NAMES)
    assert meta["sklearn_version"] == sklearn.__version__
    assert meta["random_state"] == 0
    assert meta["window"]["window_s"] == 1.5
    for key in ("videos_sha256", "truth_sha256", "content_sha256"):
        assert meta["dataset"][key] == ds.meta[key]
    assert 0.0 < meta["window_threshold"] < 1.0
    assert len(meta["model_sha256"]) == 64
    model, loaded = load_model(path)
    assert loaded == meta
    assert model.predict_proba(ds.X[:3]).shape == (3, 2)


def test_missing_model_file_clear_error(tmp_path: Path) -> None:
    with pytest.raises(ModelLoadError, match="make ml-train"):
        load_model(tmp_path / "nope.joblib")


def test_model_hash_mismatch_rejected(tmp_path: Path) -> None:
    result = train(synthetic(), random_state=0, n_splits=4)
    path = tmp_path / "m.joblib"
    save_model(result, path)
    meta_path = path.with_suffix(".json")
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    meta["model_sha256"] = "0" * 64
    meta_path.write_text(json.dumps(meta), encoding="utf-8")
    with pytest.raises(ModelLoadError, match="sha256"):
        load_model(path)
