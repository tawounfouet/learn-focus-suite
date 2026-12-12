"""Jalon J4 : dépôts de fichiers (media_uploads) — usage, nom d'origine, dépôt en plusieurs parties.

Révision : 0013_media_uploads
Précédente : 0012_audit_log
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0013_media_uploads"
down_revision: str | None = "0012_audit_log"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("media_uploads", sa.Column("purpose", sa.Text(), server_default="resource", nullable=False))
    op.add_column("media_uploads", sa.Column("file_name", sa.Text(), server_default="", nullable=False))
    op.add_column("media_uploads", sa.Column("multipart_upload_id", sa.Text(), nullable=True))
    op.create_index(
        "ix_media_uploads_pending",
        "media_uploads",
        ["created_at"],
        unique=False,
        postgresql_where=sa.text("status = 'pending'"),
    )
    op.create_check_constraint(
        op.f("ck_media_uploads_purpose_known"),
        "media_uploads",
        "purpose IN ('avatar', 'cover', 'resource', 'video')",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_media_uploads_purpose_known"), "media_uploads", type_="check")
    op.drop_index(
        "ix_media_uploads_pending", table_name="media_uploads", postgresql_where=sa.text("status = 'pending'")
    )
    op.drop_column("media_uploads", "multipart_upload_id")
    op.drop_column("media_uploads", "file_name")
    op.drop_column("media_uploads", "purpose")
