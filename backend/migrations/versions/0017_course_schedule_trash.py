"""Studio, lot 3 : planification de la publication et corbeille des cours.

Révision : 0017_course_schedule_trash
Précédente : 0016_content_images
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0017_course_schedule_trash"
down_revision: str | None = "0016_content_images"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Une valeur ajoutée à un type énuméré n'est utilisable qu'une fois validée : hors transaction.
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE course_status ADD VALUE IF NOT EXISTS 'scheduled' AFTER 'review'")
    op.add_column("courses", sa.Column("scheduled_at", sa.TIMESTAMP(timezone=True), nullable=True))
    op.add_column("courses", sa.Column("trashed_at", sa.TIMESTAMP(timezone=True), nullable=True))
    op.create_index(
        "ix_courses_scheduled",
        "courses",
        ["scheduled_at"],
        unique=False,
        postgresql_where=sa.text("status = 'scheduled'"),
    )
    op.create_index(
        "ix_courses_trashed",
        "courses",
        ["trashed_at"],
        unique=False,
        postgresql_where=sa.text("trashed_at IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index(
        "ix_courses_trashed", table_name="courses", postgresql_where=sa.text("trashed_at IS NOT NULL")
    )
    op.drop_index(
        "ix_courses_scheduled", table_name="courses", postgresql_where=sa.text("status = 'scheduled'")
    )
    op.drop_column("courses", "trashed_at")
    op.drop_column("courses", "scheduled_at")
    # PostgreSQL ne retire pas une valeur d'un type énuméré : on recrée le type sans « scheduled ».
    op.execute("UPDATE courses SET status = 'draft' WHERE status = 'scheduled'")
    op.execute("ALTER TYPE course_status RENAME TO course_status_old")
    op.execute("CREATE TYPE course_status AS ENUM ('draft', 'review', 'published', 'archived')")
    op.execute(
        "ALTER TABLE courses ALTER COLUMN status DROP DEFAULT, "
        "ALTER COLUMN status TYPE course_status USING status::text::course_status, "
        "ALTER COLUMN status SET DEFAULT 'draft'"
    )
    op.execute("DROP TYPE course_status_old")
