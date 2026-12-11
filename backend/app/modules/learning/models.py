"""Tables de l'apprentissage (docs/DATA_MODEL.md, section « Apprentissage ») : enrollments,
lesson_progress, activity_daily. `certificates` arrive au lot 4 du jalon J2."""

import uuid
from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, UniqueConstraint, func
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


class LessonProgress(Base):
    """Leçon terminée. `RESTRICT` sur la leçon (R10) : une leçon déjà suivie ne se supprime pas."""

    __tablename__ = "lesson_progress"

    enrollment_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("enrollments.id", ondelete="CASCADE"), primary_key=True
    )
    lesson_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("lessons.id", ondelete="RESTRICT"), primary_key=True, index=True
    )
    completed_at: Mapped[datetime] = mapped_column(server_default=func.now())


class ActivityDaily(Base):
    """Minutes d'apprentissage par jour, à la date locale de l'utilisateur au moment de l'activité (R5).
    Un changement de fuseau ne réécrit pas les jours passés (R7)."""

    __tablename__ = "activity_daily"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    day: Mapped[date] = mapped_column(primary_key=True)
    minutes: Mapped[int] = mapped_column(Integer)

    __table_args__ = (CheckConstraint("minutes >= 0", name="minutes_positive"),)
