"""Minutes d'apprentissage comptées une seule fois par leçon (R5).

Révision : 0018_credited_lessons
Précédente : 0017_course_schedule_trash
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0018_credited_lessons"
down_revision: str | None = "0017_course_schedule_trash"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "enrollments",
        sa.Column(
            "credited_lesson_ids",
            postgresql.ARRAY(sa.Uuid()),
            server_default=sa.text("'{}'::uuid[]"),
            nullable=False,
        ),
    )
    # Les leçons terminées à ce jour ont déjà été comptées.
    op.execute(
        """
        UPDATE enrollments AS e
        SET credited_lesson_ids = ARRAY(
            SELECT p.lesson_id FROM lesson_progress AS p WHERE p.enrollment_id = e.id ORDER BY p.lesson_id
        )
        WHERE EXISTS (SELECT 1 FROM lesson_progress AS p WHERE p.enrollment_id = e.id)
        """
    )


def downgrade() -> None:
    op.drop_column("enrollments", "credited_lesson_ids")
