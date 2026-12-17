"""F41 AC1–AC4: ảnh khung hiển thị lúc tạo cảnh báo."""

import uuid
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from postcare.db.models import Alert, AlertSnapshot, Camera, User
from postcare.db.types import utcnow
from postcare.domain.security import hash_password
from postcare.domain.snapshots import purge_expired
from postcare.schemas.enums import DisplayMode, UserRole
from tests.conftest import PASSWORD

Login = Callable[[str], dict[str, str]]

JPEG = b"\xff\xd8display-frame\xff\xd9"
SKELETON = b"\xff\xd8skeleton-frame\xff\xd9"


def _alert_id(db: Session, event_id: int) -> int:
    db.expire_all()
    alert_id = db.scalar(select(Alert.id).where(Alert.event_id == event_id))
    assert alert_id is not None
    return alert_id


def _snapshots(db: Session) -> int:
    db.expire_all()
    return db.scalar(select(func.count()).select_from(AlertSnapshot)) or 0


def test_alert_gets_latest_display_frame(
    app: Any,
    client: TestClient,
    open_session: Any,
    post_event: Any,
    db: Session,
    login: Login,
) -> None:
    db.execute(update(Camera).where(Camera.id == 1).values(display_mode=DisplayMode.SKELETON))
    db.commit()
    app.state.frames.put(1, JPEG)  # display: đã render theo chế độ hiển thị
    app.state.frames.put(1, SKELETON, view="skeleton")
    r = post_event("BED_EXIT", "HIGH")
    assert r.status_code == 201, r.text
    alert_id = _alert_id(db, r.json()["id"])

    snap = db.get(AlertSnapshot, alert_id)
    assert snap is not None
    assert snap.display_mode == DisplayMode.SKELETON
    detail = client.get(f"/api/v1/alerts/{alert_id}", headers=login("nurse"))
    assert detail.json()["snapshot_expires_at"] is not None

    img = client.get(f"/api/v1/alerts/{alert_id}/snapshot", headers=login("nurse"))
    assert img.status_code == 200
    assert img.headers["content-type"] == "image/jpeg"
    assert img.headers["cache-control"] == "no-store"
    assert img.content == JPEG  # khung display, không phải khung skeleton

    listed = client.get("/api/v1/alerts", headers=login("nurse")).json()["items"]
    assert listed[0]["snapshot_expires_at"] is not None


def test_no_frame_no_snapshot(
    client: TestClient, open_session: Any, post_event: Any, db: Session, login: Login
) -> None:
    r = post_event("BED_EXIT", "HIGH")
    assert r.status_code == 201
    alert_id = _alert_id(db, r.json()["id"])
    assert _snapshots(db) == 0
    detail = client.get(f"/api/v1/alerts/{alert_id}", headers=login("nurse"))
    assert detail.json()["snapshot_expires_at"] is None
    img = client.get(f"/api/v1/alerts/{alert_id}/snapshot", headers=login("nurse"))
    assert img.status_code == 404
    assert img.json()["error"]["code"] == "NOT_FOUND"


def test_stale_frame_no_snapshot(
    app: Any, open_session: Any, post_event: Any, db: Session, settings: Any
) -> None:
    old = utcnow() - timedelta(seconds=settings.stream_stale_frame_s + 1)
    app.state.frames.put(1, JPEG, received_at=old)
    assert post_event("BED_EXIT", "HIGH").status_code == 201
    assert _snapshots(db) == 0


def test_log_event_no_snapshot(app: Any, open_session: Any, post_event: Any, db: Session) -> None:
    app.state.frames.put(1, JPEG)
    assert post_event("POSTURE_CHANGE", "LOG").status_code == 201
    assert _snapshots(db) == 0


def test_resend_same_event_uid_no_new_snapshot(
    app: Any, open_session: Any, post_event: Any, db: Session
) -> None:
    app.state.frames.put(1, JPEG)
    uid = str(uuid.uuid4())
    assert post_event("BED_EXIT", "HIGH", event_uid=uid).status_code == 201
    app.state.frames.put(1, b"\xff\xd8newer\xff\xd9")
    assert post_event("BED_EXIT", "HIGH", event_uid=uid).status_code == 200
    assert _snapshots(db) == 1
    db.expire_all()
    snap = db.scalars(select(AlertSnapshot)).one()
    db.refresh(snap, ["image"])
    assert snap.image == JPEG


def test_expired_snapshot_hidden_and_purged(
    app: Any,
    client: TestClient,
    open_session: Any,
    post_event: Any,
    db: Session,
    login: Login,
) -> None:
    app.state.frames.put(1, JPEG)
    r = post_event("BED_EXIT", "HIGH")
    alert_id = _alert_id(db, r.json()["id"])
    db.execute(
        update(AlertSnapshot).values(expires_at=utcnow() - timedelta(seconds=1))
    )  # quá 1 giờ
    db.commit()

    detail = client.get(f"/api/v1/alerts/{alert_id}", headers=login("nurse"))
    assert detail.json()["snapshot_expires_at"] is None
    img = client.get(f"/api/v1/alerts/{alert_id}/snapshot", headers=login("nurse"))
    assert img.status_code == 404

    assert purge_expired(db) == 1
    assert _snapshots(db) == 0


def test_purge_keeps_live_snapshot(
    app: Any, open_session: Any, post_event: Any, db: Session, settings: Any
) -> None:
    app.state.frames.put(1, JPEG)
    post_event("BED_EXIT", "HIGH")
    snap = db.scalars(select(AlertSnapshot)).one()
    ttl = (snap.expires_at - db.get(Alert, snap.alert_id).created_at).total_seconds()  # type: ignore[union-attr]
    assert ttl == pytest.approx(settings.alert_snapshot_ttl_s)
    assert purge_expired(db) == 0
    assert _snapshots(db) == 1


def test_snapshot_requires_staff(
    app: Any,
    client: TestClient,
    open_session: Any,
    post_event: Any,
    db: Session,
    login: Login,
) -> None:
    app.state.frames.put(1, JPEG)
    alert_id = _alert_id(db, post_event("BED_EXIT", "HIGH").json()["id"])
    assert client.get(f"/api/v1/alerts/{alert_id}/snapshot").status_code == 401
    db.add(
        User(
            username="family",
            full_name="Người nhà thử nghiệm",
            password_hash=hash_password(PASSWORD),
            role=UserRole.FAMILY,
        )
    )
    db.commit()
    r = client.get(f"/api/v1/alerts/{alert_id}/snapshot", headers=login("family"))
    assert r.status_code == 403
