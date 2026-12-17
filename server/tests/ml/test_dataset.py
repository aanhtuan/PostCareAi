"""F40 AC1: dựng cửa sổ và nhãn từ observations dev (R1–R3)."""

from pathlib import Path

import numpy as np
import pytest

from postcare.ml.dataset import (
    DatasetError,
    WindowParams,
    build_dataset,
    group_of,
    load_dataset,
    save_dataset,
    window_labels,
)
from postcare.ml.features import FeatureParams
from tests.ml.helpers import Pose, fall, mrow, sequence, standing, trow, write_observations

W = WindowParams()


def _write(tmp: Path, video_id: str, pose: Pose, seconds: float) -> None:
    write_observations(tmp / video_id / "observations.jsonl", sequence(pose, seconds))


def test_window_labels_from_truth() -> None:
    ends = np.arange(1.5, 6.0 + 1e-9, 0.25)
    labels = window_labels(ends, [(3.0, 3.5)], W)
    lab = dict(zip(np.round(ends, 2).tolist(), labels.tolist(), strict=True))
    # dương: mốc cuối trong [start, end + label_tail_s] = [3.0, 4.5]
    assert all(lab[t] == 1 for t in (3.0, 3.25, 3.5, 4.0, 4.5))
    # âm: cách vùng dương ít nhất label_gap_s
    assert all(lab[t] == 0 for t in (1.5, 1.75, 2.0, 5.5, 5.75, 6.0))
    # cửa sổ ngay trước nhãn dương không thành dương (bị bỏ)
    assert lab[2.75] == -1


def test_ambiguous_windows_dropped(tmp_path: Path) -> None:
    _write(tmp_path, "v1", fall(t_start=3.0), 6.0)
    ds = build_dataset([mrow("v1")], [trow("v1", 3.0, 3.5)], tmp_path, W, FeatureParams())
    assert set(np.unique(ds.y).tolist()) == {0, 1}
    t = np.round(ds.t_end, 2)
    assert not np.any((t > 2.0) & (t < 3.0))
    assert not np.any((t > 4.5) & (t < 5.5))
    assert ds.X.shape == (len(ds.y), len(ds.feature_names))


def test_rejects_test_split(tmp_path: Path) -> None:
    _write(tmp_path, "t1", standing(), 3.0)
    with pytest.raises(DatasetError, match="test"):
        build_dataset([mrow("t1", split="test")], [], tmp_path, W, FeatureParams())
    with pytest.raises(DatasetError, match="test"):
        build_dataset([mrow("t1")], [], tmp_path, W, FeatureParams(), split="test")


def test_only_allowed_sources(tmp_path: Path) -> None:
    _write(tmp_path, "px", standing(), 3.0)
    _write(tmp_path, "g1", standing(), 3.0)
    ds = build_dataset([mrow("px", source="Pexels"), mrow("g1")], [], tmp_path, W, FeatureParams())
    assert set(ds.video_ids.tolist()) == {"g1"}


def test_groups_keep_cameras_of_same_take_together(tmp_path: Path) -> None:
    cam0 = mrow(
        "urfd_fall01_cam0", source="URFD", participant_id="urfd-unknown", session_id="urfd-fall-01"
    )
    cam1 = mrow(
        "urfd_fall01_cam1", source="URFD", participant_id="urfd-unknown", session_id="urfd-fall-01"
    )
    other = mrow(
        "urfd_fall02_cam0", source="URFD", participant_id="urfd-unknown", session_id="urfd-fall-02"
    )
    gmd = mrow("gmd_s1_fall_01", participant_id="gmd-S1", session_id="gmd-S1")
    assert group_of(cam0) == group_of(cam1)
    assert group_of(cam0) != group_of(other)
    assert group_of(gmd) == "participant:gmd-S1"
    for r in (cam0, cam1, other):
        _write(tmp_path, r.video_id, standing(), 3.0)
    ds = build_dataset([cam0, cam1, other], [], tmp_path, W, FeatureParams())
    g = dict(zip(ds.video_ids.tolist(), ds.groups.tolist(), strict=True))
    assert g["urfd_fall01_cam0"] == g["urfd_fall01_cam1"] != g["urfd_fall02_cam0"]


def test_missing_observations_are_reported(tmp_path: Path) -> None:
    _write(tmp_path, "g1", standing(), 3.0)
    ds = build_dataset([mrow("g1"), mrow("g2")], [], tmp_path, W, FeatureParams())
    assert ds.skipped == ["g2"]


def test_dataset_deterministic(tmp_path: Path) -> None:
    obs_dir = tmp_path / "obs"
    _write(obs_dir, "v1", fall(t_start=3.0), 6.0)
    _write(obs_dir, "v2", standing(), 4.0)
    rows = [mrow("v1"), mrow("v2", participant_id="gmd-S2", session_id="gmd-S2")]
    truth = [trow("v1", 3.0, 3.5)]
    a = build_dataset(rows, truth, obs_dir, W, FeatureParams())
    b = build_dataset(rows, truth, obs_dir, W, FeatureParams())
    save_dataset(a, tmp_path / "a.npz")
    save_dataset(b, tmp_path / "b.npz")
    la, lb = load_dataset(tmp_path / "a.npz"), load_dataset(tmp_path / "b.npz")
    assert la.X.tobytes() == lb.X.tobytes()
    assert la.y.tolist() == lb.y.tolist()
    assert la.groups.tolist() == lb.groups.tolist()
    assert la.meta == lb.meta
    assert la.meta["content_sha256"] == a.content_hash()
