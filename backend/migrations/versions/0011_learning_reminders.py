"""Jalon J2, clôture : rappels d'apprentissage envoyés (learning_reminders).

Révision : 0011_learning_reminders
Précédente : 0010_procrastinate
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0011_learning_reminders"
down_revision: str | None = "0010_procrastinate"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "learning_reminders",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("local_day", sa.Date(), nullable=False),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column(
            "sent_at", postgresql.TIMESTAMP(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.CheckConstraint("kind IN ('streak', 'inactive')", name=op.f("ck_learning_reminders_kind_known")),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_learning_reminders_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("user_id", "local_day", name=op.f("pk_learning_reminders")),
    )


def downgrade() -> None:
    op.drop_table("learning_reminders")
