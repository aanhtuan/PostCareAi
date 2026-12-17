"""Ảnh khung hiển thị lúc tạo cảnh báo (F41, QA#40).

Ảnh là bytes JPEG mà worker đã render theo `display_mode` (F28); domain không giải mã hay sửa.
Không ghi đĩa, không log. Hết hạn sau `alert_snapshot_ttl_s`.
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, undefer

from postcare.db.models import Alert, AlertSnapshot, Camera
from postcare.db.types import utcnow
from postcare.domain.errors import DomainError


@dataclass(frozen=True)
class CapturedFrame:
    data: bytes
    captured_at: datetime


# API truyền vào `ingest_event`: lấy khung hiển thị còn mới của camera, hoặc `None`.
FrameCapture = Callable[[Camera], CapturedFrame | None]


def attach_snapshot(
    db: Session, alert: Alert, camera: Camera, frame: CapturedFrame, ttl_s: float
) -> None:
    """Thêm ảnh vào transaction hiện tại (R1, R2). Caller commit."""
    db.add(
        AlertSnapshot(
            alert_id=alert.id,
            image=frame.data,
            display_mode=camera.display_mode,
            captured_at=frame.captured_at,
            expires_at=alert.created_at + timedelta(seconds=ttl_s),
        )
    )


def is_live(snapshot: AlertSnapshot | None, now: datetime | None = None) -> bool:
    return snapshot is not None and snapshot.expires_at > (now or utcnow())


def snapshot_image(db: Session, alert_id: int) -> bytes:
    """Bytes JPEG của ảnh còn hạn; không có hoặc hết hạn → 404 (R4, R6)."""
    snap = db.scalar(
        select(AlertSnapshot)
        .options(undefer(AlertSnapshot.image))
        .where(AlertSnapshot.alert_id == alert_id)
    )
    if snap is None or not is_live(snap):
        raise DomainError("NOT_FOUND", "Không có khung hình lúc cảnh báo", 404)
    return snap.image


def purge_expired(db: Session, now: datetime | None = None) -> int:
    """Xóa ảnh đã hết hạn (R4). Trả số dòng đã xóa."""
    result = db.execute(delete(AlertSnapshot).where(AlertSnapshot.expires_at <= (now or utcnow())))
    db.commit()
    return int(result.rowcount or 0)  # type: ignore[attr-defined]
