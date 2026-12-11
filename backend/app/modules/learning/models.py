"""Tables de l'apprentissage (docs/DATA_MODEL.md, section « Apprentissage ») : enrollments.
`lesson_progress`, `activity_daily` et `certificates` arrivent avec la progression (jalon J2, lots 3 et 4)."""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import ForeignKey, Index, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.ids import new_id
from app.core.types import pg_enum


class EnrollmentStatus(StrEnum):
    ACTIVE = "active"
    REVOKED = "revoked"  # après un remboursement (R3, jalon J4)


class Enrollment(Base):
    __tablename__ = "enrollments"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    course_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("courses.id", ondelete="RESTRICT"))
    status: Mapped[EnrollmentStatus] = mapped_column(
        pg_enum(EnrollmentStatus, "enrollment_status"), server_default=EnrollmentStatus.ACTIVE.value
    )
    enrolled_at: Mapped[datetime] = mapped_column(server_default=func.now())
    revoked_at: Mapped[datetime | None]
    last_lesson_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("lessons.id", ondelete="SET NULL"))
    last_activity_at: Mapped[datetime] = mapped_column(server_default=func.now())
    # Effacé si une leçon est décochée (R6).
    completed_at: Mapped[datetime | None]

    __table_args__ = (
        # Une inscription par apprenant et par cours, réactivée en cas de rachat (R2).
        UniqueConstraint("user_id", "course_id"),
        Index(None, "course_id", "status"),
    )
