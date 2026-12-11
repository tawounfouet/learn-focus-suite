"""Rappels d'apprentissage (préférence `learningReminders`, R14).

Chaque heure, le worker passe en revue les apprenants qui ont un cours en cours. À 18 h dans leur
fuseau, il envoie au plus un rappel par jour local :
- **série en jeu** : de l'activité hier, rien encore aujourd'hui (R7) ;
- **inactivité** : rien depuis 7, 14, 21 ou 28 jours (un rappel par semaine, quatre au plus).
Rappel in-app et e-mail ; la préférence désactivée coupe les deux.
"""

from datetime import date, datetime, timedelta

from sqlalchemy import exists, func, select, true
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.catalog.models import Course
from app.modules.identity.models import User, UserStatus
from app.modules.learning.models import ActivityDaily, Enrollment, EnrollmentStatus
from app.modules.learning.service import local_day, streak_days, user_zone
from app.modules.notifications.models import LearningReminder, NotificationKind
from app.modules.notifications.service import Notifier

REMINDER_HOUR = 18
INACTIVE_STEP_DAYS = 7
INACTIVE_MAX_DAYS = 28


async def _resume(db: AsyncSession, user: User) -> tuple[Enrollment, Course] | None:
    """Cours en cours le plus récemment suivi."""
    row = (
        await db.execute(
            select(Enrollment, Course)
            .join(Course, Course.id == Enrollment.course_id)
            .where(
                Enrollment.user_id == user.id,
                Enrollment.status == EnrollmentStatus.ACTIVE,
                Enrollment.completed_at.is_(None),
            )
            .order_by(Enrollment.last_activity_at.desc())
            .limit(1)
        )
    ).first()
    return (row[0], row[1]) if row else None


def _link(enrollment: Enrollment, course: Course) -> str:
    if enrollment.last_lesson_id:
        return f"/courses/{course.slug}/learn/{enrollment.last_lesson_id}"
    return f"/courses/{course.slug}"


async def send_learning_reminders(db: AsyncSession, notifier: Notifier, now: datetime) -> int:
    """Envoie les rappels dus à cet instant. Idempotent : relancé dans la même heure, il n'envoie rien."""
    candidates = await db.scalars(
        select(User).where(
            User.status == UserStatus.ACTIVE,
            User.anonymized_at.is_(None),
            User.email_verified_at.is_not(None),
            func.coalesce(User.preferences["learningReminders"].as_boolean(), true()),
            exists().where(
                Enrollment.user_id == User.id,
                Enrollment.status == EnrollmentStatus.ACTIVE,
                Enrollment.completed_at.is_(None),
            ),
        )
    )
    sent = 0
    for user in list(candidates):
        if now.astimezone(user_zone(user)).hour != REMINDER_HOUR:
            continue
        today = local_day(user, now)
        resume = await _resume(db, user)
        if resume is None:
            continue
        enrollment, course = resume
        last_activity: date | None = await db.scalar(
            select(func.max(ActivityDaily.day)).where(
                ActivityDaily.user_id == user.id, ActivityDaily.minutes > 0, ActivityDaily.day <= today
            )
        )
        enrolled_day = local_day(user, enrollment.enrolled_at)
        last_seen = max(d for d in (last_activity, enrolled_day) if d is not None)
        if last_activity == today:
            continue
        if last_activity == today - timedelta(days=1):
            streak = await streak_days(db, user, now)
            kind, title = "streak", "Votre série est en jeu"
            message = (
                f"Vous apprenez depuis {streak} jour{'s' if streak > 1 else ''} d'affilée. "
                f"Terminez une leçon de « {course.title} » aujourd'hui pour continuer."
            )
            level = NotificationKind.WARNING
        else:
            idle = (today - last_seen).days
            if idle == 0 or idle % INACTIVE_STEP_DAYS or idle > INACTIVE_MAX_DAYS:
                continue
            kind, title = "inactive", "On reprend ?"
            message = f"Votre cours « {course.title} » vous attend, reprenez là où vous vous étiez arrêté."
            level = NotificationKind.INFO
        inserted = await db.scalar(
            insert(LearningReminder)
            .values(user_id=user.id, local_day=today, kind=kind)
            .on_conflict_do_nothing()
            .returning(LearningReminder.user_id)
        )
        if inserted is None:
            continue  # déjà rappelé aujourd'hui
        await notifier.send(
            user,
            kind=level,
            title=title,
            message=message,
            link=_link(enrollment, course),
            email="learningReminders",
        )
        sent += 1
    return sent
