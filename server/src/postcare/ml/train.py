"""Huấn luyện bộ phân loại chuyển động bằng kiểm định chéo theo nhóm (F40 R5; ADR-0011).

So sánh `ALGORITHMS` bằng PR-AUC out-of-fold ở mức cửa sổ (`GroupKFold`: một nhóm người/phiên
không bao giờ vừa ở tập huấn luyện vừa ở tập kiểm). Thuật toán tốt nhất được huấn luyện lại trên
toàn bộ dữ liệu dev rồi lưu `movement_clf.joblib` + `movement_clf.json`.

File joblib là pickle: `load_model` kiểm tra sha256 trong metadata trước khi nạp, và chỉ nạp model
do chính lệnh `postcare ml train` sinh ra (không commit, AGENTS.md quy tắc 8).
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol

import numpy as np
from numpy.typing import NDArray
from sklearn.base import clone
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, precision_recall_curve, roc_auc_score
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from postcare.ml.dataset import Dataset
from postcare.ml.features import FEATURE_NAMES

__all__ = [
    "ALGORITHMS",
    "Classifier",
    "ModelLoadError",
    "TrainResult",
    "group_folds",
    "load_model",
    "make_model",
    "save_model",
    "train",
]


class Classifier(Protocol):
    def fit(self, x: Any, y: Any, /) -> Any: ...

    def predict_proba(self, x: Any, /) -> NDArray[np.float64]: ...


def _logreg(seed: int) -> Classifier:
    model: Classifier = make_pipeline(
        StandardScaler(),
        LogisticRegression(max_iter=2000, class_weight="balanced", random_state=seed),
    )
    return model


def _random_forest(seed: int) -> Classifier:
    model: Classifier = RandomForestClassifier(
        n_estimators=200,
        min_samples_leaf=3,
        class_weight="balanced_subsample",
        n_jobs=1,
        random_state=seed,
    )
    return model


def _hgb(seed: int) -> Classifier:
    model: Classifier = HistGradientBoostingClassifier(
        max_iter=200,
        learning_rate=0.05,
        max_leaf_nodes=15,
        l2_regularization=1.0,
        class_weight="balanced",
        early_stopping=False,
        random_state=seed,
    )
    return model


ALGORITHMS: dict[str, Callable[[int], Classifier]] = {
    "logreg": _logreg,
    "random_forest": _random_forest,
    "hist_gradient_boosting": _hgb,
}


class ModelLoadError(RuntimeError):
    """Thiếu file model, metadata không khớp, hoặc hash sai: báo lỗi rõ, không chạy âm thầm."""


@dataclass
class TrainResult:
    model: Classifier
    meta: dict[str, Any]
    oof: NDArray[np.float64]
    """Xác suất out-of-fold của thuật toán được chọn, theo thứ tự cửa sổ của dataset."""


def make_model(algorithm: str, random_state: int) -> Classifier:
    try:
        return ALGORITHMS[algorithm](random_state)
    except KeyError as exc:
        raise ValueError(f"thuật toán không hỗ trợ: {algorithm}") from exc


def group_folds(groups: NDArray[np.str_], n_splits: int) -> dict[str, int]:
    """Gán mỗi nhóm vào một fold (GroupKFold, xác định). Dùng chung cho train và cv-eval."""
    uniq = sorted(set(groups.tolist()))
    if len(uniq) < n_splits:
        raise ValueError(f"cần ít nhất {n_splits} nhóm, có {len(uniq)}")
    out: dict[str, int] = {}
    dummy = np.zeros((groups.size, 1))
    for fold, (_, test_idx) in enumerate(GroupKFold(n_splits=n_splits).split(dummy, groups=groups)):
        for g in set(groups[test_idx].tolist()):
            out[g] = fold
    return dict(sorted(out.items()))


def _oof(
    algorithm: str, ds: Dataset, folds: NDArray[np.int64], n_splits: int, seed: int
) -> NDArray[np.float64]:
    oof = np.zeros(ds.y.size, dtype=np.float64)
    for k in range(n_splits):
        test = folds == k
        model: Classifier = clone(make_model(algorithm, seed))
        model.fit(ds.X[~test], ds.y[~test])
        oof[test] = model.predict_proba(ds.X[test])[:, 1]
    return oof


def _best_f1_threshold(y: NDArray[np.int8], p: NDArray[np.float64]) -> float:
    precision, recall, thresholds = precision_recall_curve(y, p)
    f1 = 2 * precision[:-1] * recall[:-1] / np.maximum(precision[:-1] + recall[:-1], 1e-12)
    return float(np.round(thresholds[int(np.argmax(f1))], 4))


def train(ds: Dataset, *, random_state: int = 0, n_splits: int = 5) -> TrainResult:
    """So sánh thuật toán bằng PR-AUC out-of-fold, huấn luyện lại thuật toán tốt nhất."""
    if tuple(ds.feature_names) != FEATURE_NAMES:
        raise ValueError("dataset dùng thứ tự đặc trưng khác phiên bản code hiện tại")
    if ds.y.size == 0 or len(set(ds.y.tolist())) < 2:
        raise ValueError("dataset cần cả cửa sổ dương và âm")
    assignment = group_folds(ds.groups, n_splits)
    folds = np.array([assignment[g] for g in ds.groups.tolist()], dtype=np.int64)
    scores: dict[str, dict[str, float]] = {}
    oofs: dict[str, NDArray[np.float64]] = {}
    for name in ALGORITHMS:
        oof = _oof(name, ds, folds, n_splits, random_state)
        oofs[name] = oof
        scores[name] = {
            "pr_auc": round(float(average_precision_score(ds.y, oof)), 4),
            "roc_auc": round(float(roc_auc_score(ds.y, oof)), 4),
        }
    # PR-AUC cao nhất; bằng nhau thì theo thứ tự ALGORITHMS (xác định)
    best = max(ALGORITHMS, key=lambda n: scores[n]["pr_auc"])
    model = make_model(best, random_state)
    model.fit(ds.X, ds.y)
    import sklearn

    meta: dict[str, Any] = {
        "target": "ABNORMAL_MOVEMENT",
        "algorithm": best,
        "random_state": random_state,
        "feature_names": list(FEATURE_NAMES),
        "window": ds.meta.get("window", {}),
        "features": ds.meta.get("features", {}),
        "sklearn_version": sklearn.__version__,
        "numpy_version": np.__version__,
        "dataset": {
            k: ds.meta.get(k)
            for k in ("videos_sha256", "truth_sha256", "content_sha256", "videos", "skipped")
        },
        "windows": int(ds.y.size),
        "positives": int(ds.y.sum()),
        "groups": len(assignment),
        "cv": {"n_splits": n_splits, "algorithms": scores, "group_folds": assignment},
        "window_threshold": _best_f1_threshold(ds.y, oofs[best]),
    }
    return TrainResult(model=model, meta=meta, oof=oofs[best])


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def save_model(result: TrainResult, path: Path) -> None:
    """Ghi `<path>` (joblib) và `<path>.json` (metadata, kèm sha256 của file model)."""
    import joblib

    path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(result.model, path)
    meta = dict(result.meta)
    meta["model_sha256"] = _sha256(path)
    with path.with_suffix(".json").open("w", encoding="utf-8", newline="\n") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2, sort_keys=True)
        f.write("\n")
    result.meta = meta


def load_model(path: Path) -> tuple[Classifier, dict[str, Any]]:
    """Nạp model đã kiểm tra hash và thứ tự đặc trưng."""
    meta_path = path.with_suffix(".json")
    if not path.is_file() or not meta_path.is_file():
        raise ModelLoadError(
            f"Không thấy model {path} (hoặc {meta_path.name}). Chạy `make ml-train` để tạo lại, "
            "hoặc đặt abnormal_movement.ml.mode = off."
        )
    meta: dict[str, Any] = json.loads(meta_path.read_text(encoding="utf-8"))
    if meta.get("model_sha256") != _sha256(path):
        raise ModelLoadError(f"sha256 của {path} không khớp metadata; chạy lại `make ml-train`.")
    if meta.get("feature_names") != list(FEATURE_NAMES):
        raise ModelLoadError(
            f"{path} được huấn luyện với thứ tự đặc trưng khác code hiện tại; chạy `make ml-train`."
        )
    import joblib

    model: Classifier = joblib.load(path)
    return model, meta
