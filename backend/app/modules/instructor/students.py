"""Apprenants des cours du formateur (R8) et messages directs."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Literal

from sqlalchemy import exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cursor import decode_cursor, encode_cursor
from app.core.errors import not_found
from app.modules.catalog.models import Course
from app.modules.catalog.service import completed_lessons, lesson_orders, progress_fields
from app.modules.identity.models import User
from app.modules.instructor.schemas import (
    MessageIn,
    StudentCourseOut,
    StudentOut,
    StudentPage,
    StudentUserOut,
)
from app.modules.learning.models import Enrollment, EnrollmentStatus
from app.modules.notifications.models import NotificationKind
from app.modules.notifications.service import Notifier

PAGE_SIZE = 50
INACTIVE_AFTER = timedelta(days=30)  # R8 : aucune activité depuis 30 jours


def student_status(enrollment: Enrollment, now: datetime) -> Literal["active", "inactive", "completed"]:
    if enrollment.completed_at is not None:
        return "completed"
    return "inactive" if enrollment.last_activity_at < now - INACTIVE_AFTER else "active"


async def list_students(
    db: AsyncSession,
    instructor: User,
    *,
    course_id: uuid.UUID | None,
    status: Literal["active", "inactive", "completed"] | None,
    q: str | None,
    cursor: str | None,
) -> StudentPage:
    """Inscriptions actives aux cours du formateur, les plus récemment actives d'abord."""
    now = datetime.now(UTC)
    stmt = (
        select(Enrollment, User, Course)
        .join(User, User.id == Enrollment.user_id)
        .join(Course, Course.id == Enrollment.course_id)
        .where(Course.instructor_id == instructor.id, Enrollment.status == EnrollmentStatus.ACTIVE)
    )
    if course_id is not None:
        stmt = stmt.where(Course.id == course_id)
    if status == "completed":
        stmt = stmt.where(Enrollment.completed_at.is_not(None))
    elif status == "inactive":
        stmt = stmt.where(
            Enrollment.completed_at.is_(None), Enrollment.last_activity_at < now - INACTIVE_AFTER
        )
    elif status == "active":
        stmt = stmt.where(
            Enrollment.completed_at.is_(None), Enrollment.last_activity_at >= now - INACTIVE_AFTER
        )
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(User.email.ilike(pattern), func.concat(User.first_name, " ", User.last_name).ilike(pattern))
        )
    if cursor:
        moment, enrollment_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                Enrollment.last_activity_at < moment,
                (Enrollment.last_activity_at == moment) & (Enrollment.id < enrollment_id),
            )
        )
    rows = (
        await db.execute(
            stmt.order_by(Enrollment.last_activity_at.desc(), Enrollment.id.desc()).limit(PAGE_SIZE + 1)
        )
    ).all()
    more = len(rows) > PAGE_SIZE
    rows = rows[:PAGE_SIZE]
    orders = await lesson_orders(db, list({course.id for _, _, course in rows}))
    done = await completed_lessons(db, [enrollment.id for enrollment, _, _ in rows])
    items = []
    for enrollment, user, course in rows:
        progress = progress_fields(enrollment, orders.get(course.id, []), done.get(enrollment.id, set()))
        items.append(
            StudentOut(
                enrollment_id=enrollment.id,
                user=StudentUserOut(
                    id=user.id,
                    first_name=user.first_name,
                    last_name=user.last_name,
                    role=user.role,
                    bio=user.bio,
                    email=user.email,
                ),
                course=StudentCourseOut(id=course.id, title=course.title),
                progress=int(str(progress["progress"])),
                enrolled_at=enrollment.enrolled_at,
                last_activity_at=enrollment.last_activity_at,
                status=student_status(enrollment, now),
            )
        )
    last = rows[-1][0] if rows else None
    return StudentPage(
        items=items,
        next_cursor=encode_cursor(last.last_activity_at, last.id) if more and last else None,
    )


async def send_message(
    db: AsyncSession, instructor: User, learner_id: uuid.UUID, body: MessageIn, notifier: Notifier
) -> None:
    """Notification in-app, et e-mail avec le texte complet si l'apprenant l'accepte (R14)."""
    learner = await db.get(User, learner_id)
    enrolled = await db.scalar(
        select(
            exists().where(
                Enrollment.user_id == learner_id,
                Enrollment.status == EnrollmentStatus.ACTIVE,
                Enrollment.course_id == Course.id,
                Course.instructor_id == instructor.id,
            )
        )
    )
    if learner is None or learner.anonymized_at is not None or not enrolled:
        raise not_found("Apprenant")
    name = f"{instructor.first_name} {instructor.last_name}"
    await notifier.send(
        learner,
        kind=NotificationKind.INFO,
        title=f"Message de {name}",
        message=body.body,
        email="courseUpdates",
        email_body=f"{name}, votre formateur sur LearnHub, vous écrit :\n\n{body.body}",
    )
