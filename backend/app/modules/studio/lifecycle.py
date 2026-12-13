"""Studio, lot 3 : planification de la publication et corbeille des cours.

- Un cours validé par la modération avec une date future passe au statut `scheduled` ; la tâche
  `publish_scheduled` le publie à l'heure. Le formateur ou un admin peut le publier tout de suite, ou
  annuler la planification (retour en brouillon, à resoumettre).
- La corbeille reçoit les brouillons et les cours archivés. Restaurable 30 jours ; ensuite, un cours
  qui n'a jamais eu d'inscrit, de paiement ni de certificat est supprimé, les autres restent archivés.
"""

import uuid
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import exists, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError, not_found
from app.modules.admin.models import audit
from app.modules.catalog.content import image_keys
from app.modules.catalog.models import Course, CourseStatus, Lesson, Resource
from app.modules.identity.models import User
from app.modules.instructor.schemas import CourseDraftOut
from app.modules.instructor.service import draft_out, ensure_editor, ensure_not_trashed, utcnow
from app.modules.learning.models import Certificate, Enrollment
from app.modules.media.garbage import discard
from app.modules.notifications.models import NotificationKind
from app.modules.notifications.service import Notifier
from app.modules.payments.models import Payment

TRASH_RETENTION = timedelta(days=30)
TRASHABLE = (CourseStatus.DRAFT, CourseStatus.ARCHIVED)


def local_time(user: User | None, moment: datetime) -> str:
    """« 15/01/2027 à 09:30 » dans le fuseau de la personne prévenue."""
    try:
        zone = ZoneInfo(user.timezone if user else "Europe/Paris")
    except (KeyError, ValueError):
        zone = ZoneInfo("Europe/Paris")
    return moment.astimezone(zone).strftime("%d/%m/%Y à %H:%M")


async def _editable(db: AsyncSession, user: User, course_id: uuid.UUID) -> Course:
    course = await db.get(Course, course_id, with_for_update=True)
    if course is None:
        raise not_found("Cours")
    ensure_editor(course, user)
    return course


async def _publish(db: AsyncSession, course: Course, now: datetime, notifier: Notifier, notify: bool) -> None:
    course.status = CourseStatus.PUBLISHED
    course.published_at = now
    course.scheduled_at = None
    course.updated_at = now
    instructor = await db.get(User, course.instructor_id)
    if notify and instructor is not None:
        await notifier.send(
            instructor,
            kind=NotificationKind.SUCCESS,
            title="Cours publié",
            message=f"« {course.title} » est maintenant visible dans le catalogue.",
            link=f"/studio/courses/{course.id}/edit",
            email="courseUpdates",
        )


# ---------- Planification ----------


async def publish_now(
    db: AsyncSession, user: User, course_id: uuid.UUID, notifier: Notifier
) -> CourseDraftOut:
    """Cours planifié (donc déjà validé) publié sans attendre la date."""
    course = await _editable(db, user, course_id)
    if course.status is not CourseStatus.SCHEDULED:
        raise ApiError("conflict", 409, "Seul un cours planifié peut être publié tout de suite.")
    planned = course.scheduled_at
    await _publish(db, course, utcnow(), notifier, notify=course.instructor_id != user.id)
    audit(
        db,
        user.id,
        "course.publish",
        "course",
        course.id,
        before="scheduled",
        after="published",
        scheduled_at=planned.isoformat() if planned else None,
    )
    return await draft_out(db, course)


async def unschedule(db: AsyncSession, user: User, course_id: uuid.UUID) -> CourseDraftOut:
    """Annule la planification : le cours repasse en brouillon et devra être resoumis."""
    course = await _editable(db, user, course_id)
    if course.status is not CourseStatus.SCHEDULED:
        raise ApiError("conflict", 409, "Ce cours n'est pas planifié.")
    planned = course.scheduled_at
    course.status = CourseStatus.DRAFT
    course.scheduled_at = None
    course.updated_at = utcnow()
    audit(
        db,
        user.id,
        "course.unschedule",
        "course",
        course.id,
        scheduled_at=planned.isoformat() if planned else None,
    )
    return await draft_out(db, course)


async def publish_due(db: AsyncSession, notifier: Notifier, now: datetime) -> int:
    """Tâche de fond : publie les cours planifiés dont l'heure est passée."""
    due = list(
        await db.scalars(
            select(Course)
            .where(Course.status == CourseStatus.SCHEDULED, Course.scheduled_at <= now)
            .order_by(Course.scheduled_at)
            .with_for_update(skip_locked=True)
        )
    )
    for course in due:
        planned = course.scheduled_at
        await _publish(db, course, now, notifier, notify=True)
        audit(
            db,
            None,
            "course.publish",
            "course",
            course.id,
            before="scheduled",
            after="published",
            scheduled_at=planned.isoformat() if planned else None,
        )
    return len(due)


# ---------- Corbeille ----------


async def trash(db: AsyncSession, user: User, course_id: uuid.UUID) -> CourseDraftOut:
    course = await _editable(db, user, course_id)
    ensure_not_trashed(course)
    if course.status not in TRASHABLE:
        raise ApiError(
            "course_not_trashable",
            409,
            "Seuls un brouillon ou un cours archivé vont à la corbeille : archivez d'abord le cours.",
        )
    now = utcnow()
    course.trashed_at = now
    course.updated_at = now
    audit(db, user.id, "course.trash", "course", course.id, title=course.title)
    return await draft_out(db, course)


async def restore(db: AsyncSession, user: User, course_id: uuid.UUID) -> CourseDraftOut:
    course = await _editable(db, user, course_id)
    if course.trashed_at is None:
        raise ApiError("conflict", 409, "Ce cours n'est pas dans la corbeille.")
    course.trashed_at = None
    course.updated_at = utcnow()
    audit(db, user.id, "course.restore", "course", course.id, title=course.title)
    return await draft_out(db, course)


async def has_history(db: AsyncSession, course_id: uuid.UUID) -> bool:
    """Inscription, paiement ou certificat, même annulés : le cours ne se supprime pas."""
    for model in (Enrollment, Payment, Certificate):
        if await db.scalar(select(exists().where(model.course_id == course_id))):
            return True
    return False


async def _erase(db: AsyncSession, course: Course) -> None:
    """Suppression définitive : programme, quiz et ressources (cascade) ; fichiers retirés du stockage
    par la collecte de nuit, sauf s'ils servent encore (cours dupliqué)."""
    lessons = list(await db.scalars(select(Lesson).where(Lesson.course_id == course.id)))
    keys: list[str | None] = [course.cover_key]
    for lesson in lessons:
        keys.extend(image_keys(lesson.content))
    if lessons:
        keys.extend(
            await db.scalars(
                select(Resource.storage_key).where(Resource.lesson_id.in_([lesson.id for lesson in lessons]))
            )
        )
    await db.delete(course)
    await db.flush()
    await discard(db, keys)


async def delete_course(db: AsyncSession, user: User, course_id: uuid.UUID) -> None:
    course = await _editable(db, user, course_id)
    if course.trashed_at is None:
        raise ApiError("conflict", 409, "Mettez d'abord le cours à la corbeille.")
    if await has_history(db, course.id):
        raise ApiError(
            "course_has_learners",
            409,
            "Ce cours a eu des inscrits ou des paiements : il ne peut pas être supprimé, seulement archivé.",
        )
    audit(db, user.id, "course.delete", "course", course.id, title=course.title)
    await _erase(db, course)


async def purge_trash(db: AsyncSession, now: datetime) -> tuple[int, int]:
    """Tâche de nuit : après 30 jours, supprime les cours sans historique, archive les autres."""
    expired = list(
        await db.scalars(
            select(Course).where(Course.trashed_at <= now - TRASH_RETENTION).with_for_update(skip_locked=True)
        )
    )
    deleted = archived = 0
    for course in expired:
        if await has_history(db, course.id):
            course.status = CourseStatus.ARCHIVED
            course.trashed_at = None
            course.updated_at = now
            audit(db, None, "course.archive", "course", course.id, reason="trash_expired")
            archived += 1
        else:
            audit(db, None, "course.delete", "course", course.id, title=course.title, reason="trash_expired")
            await _erase(db, course)
            deleted += 1
    return deleted, archived
