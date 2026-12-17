"""F41: ảnh khung hiển thị lúc tạo cảnh báo (QA#40)."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "alert_snapshots",
        sa.Column(
            "alert_id",
            sa.BigInteger(),
            sa.ForeignKey("alerts.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("image", sa.LargeBinary(), nullable=False),
        sa.Column(
            "display_mode",
            postgresql.ENUM(name="display_mode", create_type=False),
            nullable=False,
        ),
        sa.Column("captured_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_alert_snapshots_expires_at", "alert_snapshots", ["expires_at"])


def downgrade() -> None:
    op.drop_index("ix_alert_snapshots_expires_at", table_name="alert_snapshots")
    op.drop_table("alert_snapshots")
