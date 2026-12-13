"""Modération des cours par les admins (R9, R11)."""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError, not_found, validation_error
from app.core.storage import media_url
from app.modules.admin.models import audit
from app.modules.admin.schemas import ModerationCourseOut, ModerationIn, PendingYoutubeOut
from app.modules.catalog.models import Course, CourseStatus, Lesson, Video, VideoStatus, VideoTier
from app.modules.catalog.service import course_out, learner_count_subquery, lesson_stats, public_user_out
from app.modules.identity.models import User
from app.modules.notifications.models import NotificationKind
from app.modules.notifications.service import Notifier
from app.modules.studio.lifecycle import local_time

NOTE_MIN = 10


def utcnow() -> datetime:
    return datetime.now(UTC)


def _download_url(video: Video) -> str | None:
    # Fichier statique (démonstration) ou URL pré-signée de 2 h, téléchargée sous un nom lisible.
    return media_url(video.storage_key, timedelta(hours=2), download_name=f"video-{video.id}.mp4")


async def pending_youtube(
    db: AsyncSession, course_ids: list[uuid.UUID]
) -> dict[uuid.UUID, list[PendingYoutubeOut]]:
    """Vidéos publiques sans identifiant YouTube : l'équipe doit les publier sur la chaîne LearnHub."""
    if not course_ids:
        return {}
    rows = await db.execute(
        select(Lesson.course_id, Lesson.title, Video)
        .join(Video, Video.id == Lesson.video_id)
        .where(Lesson.course_id.in_(course_ids), Video.tier == VideoTier.PUBLIC, Video.youtube_id.is_(None))
        .order_by(Lesson.position)
    )
    result: dict[uuid.UUID, list[PendingYoutubeOut]] = {}
    for course_id, title, video in rows.all():
        result.setdefault(course_id, []).append(
            PendingYoutubeOut(video_id=video.id, lesson_title=title, download_url=_download_url(video))
        )
    return result


async def list_courses(db: AsyncSession) -> list[ModerationCourseOut]:
    """Cours à valider, puis revues demandées, puis le reste par date de modification (archivés exclus)."""
    stats = lesson_stats().subquery()
    learners_sq = learner_count_subquery().subquery()
    rank = case(
        (Course.status == CourseStatus.REVIEW, 0),
        (Course.revision_requested_at.is_not(None), 1),
        else_=2,
    )
    rows = (
        await db.execute(
            select(
                Course,
                User,
                func.coalesce(stats.c.lesson_count, 0),
                func.coalesce(stats.c.duration_min, 0),
                func.coalesce(learners_sq.c.learner_count, 0),
            )
            .join(User, User.id == Course.instructor_id)
            .outerjoin(stats, stats.c.course_id == Course.id)
            .outerjoin(learners_sq, learners_sq.c.course_id == Course.id)
            .where(Course.status != CourseStatus.ARCHIVED, Course.trashed_at.is_(None))
            .order_by(rank, Course.updated_at.desc(), Course.id)
        )
    ).all()
    pending = await pending_youtube(db, [row[0].id for row in rows])
    return [
        ModerationCourseOut(
            course=course_out(course),
            instructor=public_user_out(instructor),
            lesson_count=lessons,
            duration_min=minutes,
            learner_count=learners,
            review_note=course.review_note,
            revision_requested_at=course.revision_requested_at,
            pending_youtube=pending.get(course.id, []),
        )
        for course, instructor, lessons, minutes, learners in rows
    ]


async def _apply_youtube_ids(db: AsyncSession, course: Course, body: ModerationIn) -> list[str]:
    if not body.youtube_ids:
        return []
    videos = {
        video.id: video
        for video in await db.scalars(
            select(Video)
            .join(Lesson, Lesson.video_id == Video.id)
            .where(Lesson.course_id == course.id, Video.tier == VideoTier.PUBLIC)
        )
    }
    applied = []
    for item in body.youtube_ids:
        video = videos.get(item.video_id)
        if video is None:
            raise validation_error("Vidéo publique inconnue dans ce cours.", "youtubeIds")
        video.youtube_id = item.youtube_id
        video.status = VideoStatus.READY
        applied.append(str(video.id))
    await db.flush()
    return applied


async def moderate(
    db: AsyncSession, admin: User, course_id: uuid.UUID, body: ModerationIn, notifier: Notifier
) -> ModerationCourseOut:
    course = await db.get(Course, course_id, with_for_update=True)
    if course is None:
        raise not_found("Cours")
    note = body.note or None
    if body.decision in ("reject", "unpublish") and (note is None or len(note) < NOTE_MIN):
        raise validation_error(f"Indiquez le motif ({NOTE_MIN} caractères au moins).", "note")
    expected = {
        "publish": course.status is CourseStatus.REVIEW,
        "reject": course.status is CourseStatus.REVIEW,
        # Un cours planifié a déjà été validé : il se retire comme un cours publié.
        "unpublish": course.status in (CourseStatus.PUBLISHED, CourseStatus.SCHEDULED),
        "approve_revision": course.status is CourseStatus.PUBLISHED
        and course.revision_requested_at is not None,
    }[body.decision]
    if not expected:
        raise ApiError("conflict", 409, "Cette décision ne s'applique pas au statut actuel du cours.")

    before = course.status.value
    youtube = await _apply_youtube_ids(db, course, body)
    if body.decision in ("publish", "approve_revision") and (await pending_youtube(db, [course.id])).get(
        course.id
    ):
        raise ApiError(
            "youtube_pending",
            409,
            "Une vidéo publique attend encore son identifiant YouTube : "
            "publiez-la sur la chaîne puis renseignez-le.",
        )

    now = utcnow()
    instructor = await db.get(User, course.instructor_id)
    if body.decision == "publish" and course.scheduled_at is not None and course.scheduled_at > now:
        # Date souhaitée par le formateur : la tâche `publish_scheduled` publiera à l'heure.
        course.status = CourseStatus.SCHEDULED
        course.review_note = None
        course.revision_requested_at = None
        when = local_time(instructor, course.scheduled_at)
        title, message, kind = (
            "Cours validé et planifié",
            f"« {course.title} » est validé : il sera publié le {when}.",
            NotificationKind.SUCCESS,
        )
    elif body.decision == "publish":
        course.status = CourseStatus.PUBLISHED
        course.published_at = now
        course.scheduled_at = None
        course.review_note = None
        course.revision_requested_at = None
        title, message, kind = (
            "Cours publié",
            f"« {course.title} » est maintenant visible dans le catalogue.",
            NotificationKind.SUCCESS,
        )
    elif body.decision == "reject":
        course.status = CourseStatus.DRAFT
        course.review_note = note
        title, message, kind = (
            "Cours refusé",
            f"« {course.title} » a été refusé : {note}",
            NotificationKind.WARNING,
        )
    elif body.decision == "unpublish":
        course.status = CourseStatus.DRAFT
        course.review_note = note
        course.revision_requested_at = None
        course.scheduled_at = None
        title, message, kind = (
            "Cours retiré du catalogue",
            f"« {course.title} » a été dépublié : {note}",
            NotificationKind.WARNING,
        )
    else:
        course.revision_requested_at = None
        title, message, kind = (
            "Revue validée",
            f"La revue de « {course.title} » est validée : le cours reste en ligne.",
            NotificationKind.SUCCESS,
        )
    course.updated_at = now
    audit(
        db,
        admin.id,
        f"course.{body.decision}",
        "course",
        course.id,
        before=before,
        after=course.status.value,
        note=note,
        youtube_videos=youtube or None,
        scheduled_at=(
            course.scheduled_at.isoformat()
            if course.status is CourseStatus.SCHEDULED and course.scheduled_at
            else None
        ),
    )
    if instructor is not None:
        await notifier.send(
            instructor,
            kind=kind,
            title=title,
            message=message,
            link=f"/studio/courses/{course.id}/edit",
            email="courseUpdates",
        )
    await db.flush()
    await db.refresh(course)
    items = [item for item in await list_courses(db) if item.course.id == course.id]
    return items[0]
