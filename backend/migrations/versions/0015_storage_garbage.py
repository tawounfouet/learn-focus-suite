"""Jalon J4 : fichiers retirés à effacer du stockage (photos, couvertures, ressources).

Révision : 0015_storage_garbage
Précédente : 0014_payments
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0015_storage_garbage"
down_revision: str | None = "0014_payments"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "storage_garbage",
        sa.Column("key", sa.Text(), nullable=False),
        sa.Column(
            "discarded_at",
            postgresql.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("key", name=op.f("pk_storage_garbage")),
    )
    op.create_index(
        op.f("ix_storage_garbage_discarded_at"), "storage_garbage", ["discarded_at"], unique=False
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_storage_garbage_discarded_at"), table_name="storage_garbage")
    op.drop_table("storage_garbage")
