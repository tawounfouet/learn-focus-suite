"""Éditeur de cours du formateur : création, mise à jour qui conserve les identifiants, duplication,
archivage, soumission à la modération (R9, R10, R11)."""

import re
import unicodedata
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError, not_found, validation_error
from app.core.ids import new_id
from app.modules.admin.models import audit
from app.modules.catalog.content import image_keys, signed_content
from app.modules.catalog.models import (
    Course,
    CourseStatus,
    LessonAccess,
    LessonType,
    Module,
    QuizQuestion,
    Resource,
    ResourceKind,
    Video,
    VideoStatus,
    VideoTier,
)
from app.modules.catalog.models import Lesson as LessonModel
from app.modules.catalog.service import (
    course_out,
    ensure_owner,
    learner_count_subquery,
    lesson_stats,
    public_user_out,
)
from app.modules.identity.models import User, UserRole, UserStatus
from app.modules.instructor.schemas import (
    CourseDraftIn,
    CourseDraftOut,
    InstructorCourseOut,
    LessonDraftOut,
    LessonIn,
    LessonVideoOut,
    ModuleDraftOut,
    ModuleIn,
    QuizQuestionIn,
    QuizQuestionOut,
    ResourceIn,
    ResourceOut,
    VideoIn,
    VideoOut,
)
from app.modules.learning.models import Enrollment, EnrollmentStatus, LessonProgress
from app.modules.media.garbage import discard
from app.modules.media.service import ready_upload
from app.modules.notifications.models import NotificationKind
from app.modules.notifications.service import Notifier
from app.modules.payments.stats import revenue_by_course


def utcnow() -> datetime:
    return datetime.now(UTC)


def slugify(title: str) -> str:
    ascii_title = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_title.lower()).strip("-")
    return slug[:60].strip("-") or "cours"


async def unique_slug(db: AsyncSession, title: str) -> str:
    base = slugify(title)
    taken = set(await db.scalars(select(Course.slug).where(Course.slug.like(f"{base}%"))))
    if base not in taken:
        return base
    index = 2
    while f"{base}-{index}" in taken:
        index += 1
    return f"{base}-{index}"


def default_content(title: str, lesson_type: LessonType) -> list[dict[str, Any]]:
    if lesson_type is LessonType.QUIZ:
        return []
    return [{"type": "paragraph", "text": f"Contenu de la leçon « {title} », à compléter par le formateur."}]


def ensure_editor(course: Course, user: User) -> None:
    """Formateur du cours, ou admin (Studio : un admin modifie le cours de n'importe quel formateur)."""
    if user.role is not UserRole.ADMIN:
        ensure_owner(course, user)


def ensure_not_trashed(course: Course) -> None:
    """Un cours dans la corbeille se lit, mais ne se modifie qu'après restauration."""
    if course.trashed_at is not None:
        raise ApiError(
            "course_trashed", 409, "Ce cours est dans la corbeille : restaurez-le pour le modifier."
        )


SCHEDULE_MIN = timedelta(minutes=5)
SCHEDULE_MAX = timedelta(days=366)


def apply_schedule(db: AsyncSession, user: User, course: Course, body: CourseDraftIn) -> None:
    """Date de publication souhaitée (brouillon) ou planifiée (cours validé, statut `scheduled`)."""
    if "scheduled_at" not in body.model_fields_set or body.scheduled_at == course.scheduled_at:
        return
    value = body.scheduled_at
    if course.status in (CourseStatus.PUBLISHED, CourseStatus.ARCHIVED):
        if value is not None:
            raise validation_error("Un cours publié ou archivé ne se planifie pas.", "scheduledAt")
        return
    if course.status is CourseStatus.SCHEDULED and value is None:
        raise validation_error(
            "Pour retirer la date, annulez la planification (le cours repasse en brouillon).", "scheduledAt"
        )
    if value is not None:
        now = utcnow()
        if value < now + SCHEDULE_MIN:
            raise validation_error("Choisissez une date dans au moins 5 minutes.", "scheduledAt")
        if value > now + SCHEDULE_MAX:
            raise validation_error("La publication se planifie au plus un an à l'avance.", "scheduledAt")
    course.scheduled_at = value
    if course.status is CourseStatus.SCHEDULED:
        audit(
            db,
            user.id,
            "course.schedule",
            "course",
            course.id,
            scheduled_at=value.isoformat() if value else None,
        )


def audit_admin_edit(db: AsyncSession, user: User, course: Course, action: str, **details: Any) -> None:
    """Journalise ce qu'un admin fait sur le cours d'un autre formateur."""
    if user.role is UserRole.ADMIN and course.instructor_id != user.id:
        audit(db, user.id, action, "course", course.id, **details)


async def _owned(db: AsyncSession, user: User, course_id: uuid.UUID) -> Course:
    """Cours modifiable par l'utilisateur, verrouillé pour la durée de la transaction."""
    course = await db.get(Course, course_id, with_for_update=True)
    if course is None:
        raise not_found("Cours")
    ensure_editor(course, user)
    return course


# ---------- Lecture ----------


async def draft_out(db: AsyncSession, course: Course) -> CourseDraftOut:
    modules = list(
        await db.scalars(select(Module).where(Module.course_id == course.id).order_by(Module.position))
    )
    lessons = list(
        await db.scalars(
            select(LessonModel).where(LessonModel.course_id == course.id).order_by(LessonModel.position)
        )
    )
    lesson_ids = [lesson.id for lesson in lessons]
    questions: dict[uuid.UUID, list[QuizQuestion]] = {}
    resources: dict[uuid.UUID, list[Resource]] = {}
    if lesson_ids:
        for q in await db.scalars(
            select(QuizQuestion).where(QuizQuestion.lesson_id.in_(lesson_ids)).order_by(QuizQuestion.position)
        ):
            questions.setdefault(q.lesson_id, []).append(q)
        for r in await db.scalars(
            select(Resource).where(Resource.lesson_id.in_(lesson_ids)).order_by(Resource.name, Resource.id)
        ):
            resources.setdefault(r.lesson_id, []).append(r)
    video_ids = [lesson.video_id for lesson in lessons if lesson.video_id is not None]
    videos = (
        {v.id: v for v in await db.scalars(select(Video).where(Video.id.in_(video_ids)))} if video_ids else {}
    )
    by_module: dict[uuid.UUID, list[LessonModel]] = {}
    for lesson in lessons:
        by_module.setdefault(lesson.module_id, []).append(lesson)
    return CourseDraftOut(
        course=course_out(course),
        review_note=course.review_note,
        revision_requested_at=course.revision_requested_at,
        modules=[
            ModuleDraftOut(
                id=m.id,
                title=m.title,
                lessons=[
                    LessonDraftOut(
                        id=lesson.id,
                        title=lesson.title,
                        type=lesson.type,
                        access=lesson.access,
                        duration_min=lesson.duration_min,
                        summary=lesson.summary,
                        content=signed_content(lesson.content, keep_key=True),
                        quiz=[
                            QuizQuestionOut(
                                id=q.id,
                                prompt=q.prompt,
                                options=list(q.options),
                                answer_index=q.answer_index,
                                explanation=q.explanation,
                            )
                            for q in questions.get(lesson.id, [])
                        ],
                        resources=[
                            ResourceOut(
                                id=r.id,
                                name=r.name,
                                kind=r.kind,
                                url=r.url,
                                has_file=r.storage_key is not None,
                            )
                            for r in resources.get(lesson.id, [])
                        ],
                        video_id=lesson.video_id,
                        video=_video_out(videos.get(lesson.video_id)) if lesson.video_id else None,
                    )
                    for lesson in by_module.get(m.id, [])
                ],
            )
            for m in modules
        ],
    )


def _video_out(video: Video | None) -> LessonVideoOut | None:
    if video is None:
        return None
    return LessonVideoOut(
        id=video.id, tier=video.tier.value, status=video.status.value, youtube_id=video.youtube_id
    )


async def get_draft(db: AsyncSession, user: User, course_id: uuid.UUID) -> CourseDraftOut:
    """Formateur du cours ; un admin peut le lire (modération)."""
    course = await db.get(Course, course_id)
    if course is None or not (user.role is UserRole.ADMIN or course.instructor_id == user.id):
        raise not_found("Cours")
    return await draft_out(db, course)


async def list_courses(db: AsyncSession, user: User) -> list[InstructorCourseOut]:
    """Tous les cours du formateur, tous statuts, les plus récemment modifiés d'abord."""
    stats = lesson_stats().subquery()
    learners_sq = learner_count_subquery().subquery()
    completed_sq = (
        select(Enrollment.course_id.label("course_id"), func.count().label("completed"))
        .where(Enrollment.status == EnrollmentStatus.ACTIVE, Enrollment.completed_at.is_not(None))
        .group_by(Enrollment.course_id)
        .subquery()
    )
    rows = (
        await db.execute(
            select(
                Course,
                func.coalesce(stats.c.lesson_count, 0),
                func.coalesce(stats.c.duration_min, 0),
                func.coalesce(learners_sq.c.learner_count, 0),
                func.coalesce(completed_sq.c.completed, 0),
            )
            .outerjoin(stats, stats.c.course_id == Course.id)
            .outerjoin(learners_sq, learners_sq.c.course_id == Course.id)
            .outerjoin(completed_sq, completed_sq.c.course_id == Course.id)
            .where(Course.instructor_id == user.id)
            .order_by(Course.updated_at.desc(), Course.id)
        )
    ).all()
    instructor = public_user_out(user)
    revenue = await revenue_by_course(db, [row[0].id for row in rows])
    return [
        InstructorCourseOut(
            course=course_out(course),
            instructor=instructor,
            lesson_count=lessons,
            duration_min=minutes,
            learner_count=learners,
            completion_rate=round(completed * 100 / learners) if learners else 0,
            revenue_cents=revenue.get(course.id, 0),
            review_note=course.review_note,
            revision_requested_at=course.revision_requested_at,
        )
        for course, lessons, minutes, learners, completed in rows
    ]


# ---------- Écriture ----------


def _apply_fields(course: Course, body: CourseDraftIn) -> None:
    course.title = body.title
    course.subtitle = body.subtitle
    course.description = body.description
    course.category = body.category
    course.level = body.level
    course.tags = list(dict.fromkeys(body.tags))
    course.objectives = [o for o in body.objectives if o]
    course.price_cents = body.price_cents or None


async def _apply_cover(db: AsyncSession, user: User, course: Course, body: CourseDraftIn) -> None:
    if "cover_upload_id" not in body.model_fields_set:
        return
    previous = course.cover_key
    if body.cover_upload_id is None:
        course.cover_key = None
    else:
        upload = await ready_upload(db, user, body.cover_upload_id, "cover", "coverUploadId")
        course.cover_key = upload.storage_key
    if previous != course.cover_key:
        await discard(db, [previous])


async def create_course(db: AsyncSession, user: User, body: CourseDraftIn) -> CourseDraftOut:
    """Un cours créé est toujours un brouillon."""
    course = Course(
        id=new_id(),
        slug=await unique_slug(db, body.title),
        instructor_id=user.id,
        status=CourseStatus.DRAFT,
        title=body.title,
        category=body.category,
        level=body.level,
    )
    _apply_fields(course, body)
    apply_schedule(db, user, course, body)
    await _apply_cover(db, user, course, body)
    db.add(course)
    await db.flush()
    await _sync_structure(db, user, course, body.modules)
    await db.refresh(course)
    return await draft_out(db, course)


async def update_course(
    db: AsyncSession, user: User, course_id: uuid.UUID, body: CourseDraftIn
) -> CourseDraftOut:
    """Un cours publié reste publié (R10). Un cours en modération ne se modifie pas."""
    course = await _owned(db, user, course_id)
    ensure_not_trashed(course)
    if course.status is CourseStatus.REVIEW:
        raise ApiError(
            "course_in_review",
            409,
            "Ce cours est en cours de modération : attendez la décision pour le modifier.",
        )
    _apply_fields(course, body)
    apply_schedule(db, user, course, body)
    await _apply_cover(db, user, course, body)
    course.updated_at = utcnow()
    await _sync_structure(db, user, course, body.modules)
    audit_admin_edit(db, user, course, "course.edit")
    await db.refresh(course)
    return await draft_out(db, course)


async def _sync_structure(db: AsyncSession, user: User, course: Course, modules_in: list[ModuleIn]) -> None:
    modules = {m.id: m for m in await db.scalars(select(Module).where(Module.course_id == course.id))}
    lessons = {
        lesson.id: lesson
        for lesson in await db.scalars(select(LessonModel).where(LessonModel.course_id == course.id))
    }
    module_ids = [m.id for m in modules_in if m.id is not None]
    lesson_ids = [lesson.id for m in modules_in for lesson in m.lessons if lesson.id is not None]
    if len(set(module_ids)) != len(module_ids) or any(i not in modules for i in module_ids):
        raise validation_error("Module inconnu ou en double dans ce cours.", "modules")
    if len(set(lesson_ids)) != len(lesson_ids) or any(i not in lessons for i in lesson_ids):
        raise validation_error("Leçon inconnue ou en double dans ce cours.", "modules")

    removed = [lesson for lesson_id, lesson in lessons.items() if lesson_id not in set(lesson_ids)]
    if removed:
        followed = set(
            await db.scalars(
                select(LessonProgress.lesson_id)
                .where(LessonProgress.lesson_id.in_([lesson.id for lesson in removed]))
                .distinct()
            )
        )
        for lesson in removed:
            if lesson.id in followed:
                raise ApiError(
                    "lesson_in_use",
                    409,
                    f"La leçon « {lesson.title} » a déjà été suivie par des apprenants : "
                    "elle ne peut pas être supprimée.",
                )
        removed_ids = [lesson.id for lesson in removed]
        await discard(
            db, await db.scalars(select(Resource.storage_key).where(Resource.lesson_id.in_(removed_ids)))
        )
        await db.execute(delete(LessonModel).where(LessonModel.id.in_(removed_ids)))
    # Positions : contraintes d'unicité différées, l'ordre final seul compte.
    for position, module_in in enumerate(modules_in):
        module = modules.get(module_in.id) if module_in.id else None
        if module is None:
            module = Module(id=new_id(), course_id=course.id, title=module_in.title, position=position)
            db.add(module)
        module.title = module_in.title
        module.position = position
        await db.flush()
        for lesson_position, lesson_in in enumerate(module_in.lessons):
            found = lessons.get(lesson_in.id) if lesson_in.id else None
            if found is None:
                lesson = LessonModel(
                    id=new_id(),
                    course_id=course.id,
                    access=LessonAccess.ENROLLED,
                    summary="",
                    content=default_content(lesson_in.title, lesson_in.type),
                )
                db.add(lesson)
            else:
                lesson = found
            lesson.module_id = module.id
            lesson.position = lesson_position
            await apply_lesson(db, user, lesson, lesson_in)
    await db.flush()
    # En dernier : les leçons gardées ont quitté les modules supprimés (sinon la cascade les emporterait).
    gone_modules = [module_id for module_id in modules if module_id not in set(module_ids)]
    if gone_modules:
        await db.execute(delete(Module).where(Module.id.in_(gone_modules)))


async def apply_lesson(db: AsyncSession, user: User, lesson: LessonModel, body: LessonIn) -> None:
    lesson.title = body.title
    lesson.type = body.type
    lesson.duration_min = body.duration_min
    if body.access is not None:
        lesson.access = body.access
    if body.summary is not None:
        lesson.summary = body.summary
    if body.content is not None:
        await _apply_content(db, user, lesson, body.content)
    if body.remove_video:
        lesson.video_id = None
    elif body.video_id is not None and body.video_id != lesson.video_id:
        video = await db.get(Video, body.video_id)
        if video is None or video.owner_id != user.id:
            raise validation_error("Vidéo inconnue.", "videoId")
        taken = await db.scalar(
            select(LessonModel.id).where(LessonModel.video_id == video.id, LessonModel.id != lesson.id)
        )
        if taken is not None:
            raise validation_error("Cette vidéo est déjà placée sur une autre leçon.", "videoId")
        lesson.video_id = video.id
    await db.flush()
    if body.quiz is not None:
        await _sync_quiz(db, lesson, body.quiz)
    if body.resources is not None:
        await _sync_resources(db, user, lesson, body.resources)


async def _apply_content(
    db: AsyncSession, user: User, lesson: LessonModel, blocks: list[dict[str, Any]]
) -> None:
    """Images : un dépôt neuf devient sa clé ; une clé existante doit déjà figurer dans la leçon
    (pas de référence à un fichier quelconque du stockage). Les images retirées sont notées pour
    le nettoyage du stockage."""
    previous = image_keys(lesson.content)
    content: list[dict[str, Any]] = []
    for block in blocks:
        if block["type"] == "image":
            block = dict(block)
            if upload_id := block.pop("uploadId", None):
                upload = await ready_upload(db, user, uuid.UUID(str(upload_id)), "image", "content")
                block["key"] = upload.storage_key
            elif block.get("key") not in previous:
                raise validation_error("Image inconnue pour cette leçon : déposez-la à nouveau.", "content")
        content.append(block)
    await discard(db, previous - image_keys(content))
    lesson.content = content


async def _sync_quiz(db: AsyncSession, lesson: LessonModel, questions_in: list[QuizQuestionIn]) -> None:
    existing = {
        q.id: q for q in await db.scalars(select(QuizQuestion).where(QuizQuestion.lesson_id == lesson.id))
    }
    keep = {q.id for q in questions_in if q.id is not None}
    if any(i not in existing for i in keep):
        raise validation_error("Question inconnue pour cette leçon.", "quiz")
    stale = [i for i in existing if i not in keep]
    if stale:
        await db.execute(delete(QuizQuestion).where(QuizQuestion.id.in_(stale)))
    for position, q_in in enumerate(questions_in):
        question = existing.get(q_in.id) if q_in.id else None
        if question is None:
            question = QuizQuestion(id=new_id(), lesson_id=lesson.id)
            db.add(question)
        question.prompt = q_in.prompt
        question.options = list(q_in.options)
        question.answer_index = q_in.answer_index
        question.explanation = q_in.explanation
        question.position = position


async def _sync_resources(
    db: AsyncSession, user: User, lesson: LessonModel, resources_in: list[ResourceIn]
) -> None:
    existing = {r.id: r for r in await db.scalars(select(Resource).where(Resource.lesson_id == lesson.id))}
    keep = {r.id for r in resources_in if r.id is not None}
    if any(i not in existing for i in keep):
        raise validation_error("Ressource inconnue pour cette leçon.", "resources")
    stale = [i for i in existing if i not in keep]
    if stale:
        await discard(db, [existing[i].storage_key for i in stale])
        await db.execute(delete(Resource).where(Resource.id.in_(stale)))
    for r_in in resources_in:
        # Le dépôt est lu avant de créer la ressource : une lecture déclenche l'écriture des objets
        # en attente, et une ressource sans source enfreindrait la contrainte « une seule source ».
        upload = (
            await ready_upload(db, user, r_in.upload_id, "resource", "resources") if r_in.upload_id else None
        )
        if upload is not None:
            expected = {ResourceKind.PDF: "application/pdf", ResourceKind.ZIP: "application/zip"}.get(
                r_in.kind
            )
            if upload.content_type != expected:
                raise validation_error(
                    "Le fichier ne correspond pas au type de ressource choisi.", "resources"
                )
        resource = existing.get(r_in.id) if r_in.id else None
        if resource is None:
            if r_in.url is None and upload is None:
                raise validation_error("Ajoutez un lien https ou déposez un fichier.", "resources")
            resource = Resource(id=new_id(), lesson_id=lesson.id)
        resource.name = r_in.name
        resource.kind = r_in.kind
        if resource.storage_key and (upload is not None or r_in.url is not None):
            await discard(db, [resource.storage_key])  # fichier remplacé
        if upload is not None:
            resource.storage_key = upload.storage_key
            resource.size_bytes = upload.size_bytes
            resource.url = None
        elif r_in.url is not None:
            resource.url = r_in.url
            resource.storage_key = None
            resource.size_bytes = None
        db.add(resource)


# ---------- Cycle de vie ----------


async def _notify_admins(db: AsyncSession, notifier: Notifier, title: str, message: str) -> None:
    admins = await db.scalars(
        select(User).where(
            User.role == UserRole.ADMIN, User.status == UserStatus.ACTIVE, User.anonymized_at.is_(None)
        )
    )
    for admin in list(admins):
        await notifier.send(
            admin, kind=NotificationKind.WARNING, title=title, message=message, link="/studio/moderation"
        )


async def submit(db: AsyncSession, user: User, course_id: uuid.UUID, notifier: Notifier) -> CourseDraftOut:
    """Brouillon → modération (R9). Les admins sont prévenus."""
    course = await _owned(db, user, course_id)
    ensure_not_trashed(course)
    if course.status is not CourseStatus.DRAFT:
        raise ApiError("conflict", 409, "Seul un brouillon peut être soumis à la modération.")
    lessons = await db.scalar(select(func.count()).where(LessonModel.course_id == course.id))
    if not lessons:
        raise validation_error("Ajoutez au moins une leçon avant de soumettre le cours.", "modules")
    course.status = CourseStatus.REVIEW
    course.review_note = None
    course.updated_at = utcnow()
    await _notify_admins(
        db, notifier, "Nouveau cours à modérer", f"« {course.title} » attend votre validation."
    )
    return await draft_out(db, course)


async def request_review(
    db: AsyncSession, user: User, course_id: uuid.UUID, notifier: Notifier
) -> CourseDraftOut:
    """Revue facultative d'un cours publié, qui reste en ligne (R11)."""
    course = await _owned(db, user, course_id)
    if course.status is not CourseStatus.PUBLISHED or course.revision_requested_at is not None:
        raise ApiError(
            "conflict", 409, "Une revue ne se demande que pour un cours publié, une fois à la fois."
        )
    course.revision_requested_at = utcnow()
    await _notify_admins(
        db,
        notifier,
        "Revue de cours demandée",
        f"{user.first_name} {user.last_name} demande une revue de « {course.title} », qui reste en ligne.",
    )
    return await draft_out(db, course)


async def set_archived(db: AsyncSession, user: User, course_id: uuid.UUID, archived: bool) -> CourseDraftOut:
    """Archivé : hors catalogue, les inscrits gardent l'accès. Désarchivé : retour en brouillon.
    Archiver un cours planifié annule sa planification."""
    course = await _owned(db, user, course_id)
    ensure_not_trashed(course)
    if course.status is CourseStatus.REVIEW:
        raise ApiError("course_in_review", 409, "Ce cours est en cours de modération.")
    if archived == (course.status is CourseStatus.ARCHIVED):
        raise ApiError(
            "conflict", 409, "Ce cours est déjà archivé." if archived else "Ce cours n'est pas archivé."
        )
    course.status = CourseStatus.ARCHIVED if archived else CourseStatus.DRAFT
    course.scheduled_at = None
    course.updated_at = utcnow()
    audit_admin_edit(db, user, course, "course.archive" if archived else "course.unarchive")
    return await draft_out(db, course)


async def duplicate(db: AsyncSession, user: User, course_id: uuid.UUID) -> CourseDraftOut:
    """Copie en brouillon : programme, contenus, quiz et ressources ; ni avis, ni inscriptions, ni note."""
    source = await db.get(Course, course_id)
    if source is None:
        raise not_found("Cours")
    ensure_editor(source, user)
    ensure_not_trashed(source)
    title = f"{source.title} (copie)"[:100]
    copy = Course(
        id=new_id(),
        slug=await unique_slug(db, title),
        title=title,
        subtitle=source.subtitle,
        description=source.description,
        category=source.category,
        level=source.level,
        tags=list(source.tags),
        objectives=list(source.objectives),
        price_cents=source.price_cents,
        currency=source.currency,
        stripe_tax_code=source.stripe_tax_code,
        status=CourseStatus.DRAFT,
        instructor_id=source.instructor_id,  # une copie faite par un admin reste au formateur
        cover_key=source.cover_key,
        review_count=0,
    )
    db.add(copy)
    await db.flush()
    module_map: dict[uuid.UUID, uuid.UUID] = {}
    for module in await db.scalars(select(Module).where(Module.course_id == source.id)):
        module_map[module.id] = new_id()
        db.add(
            Module(id=module_map[module.id], course_id=copy.id, title=module.title, position=module.position)
        )
    await db.flush()
    lessons = list(await db.scalars(select(LessonModel).where(LessonModel.course_id == source.id)))
    lesson_map = {lesson.id: new_id() for lesson in lessons}
    # Une vidéo ne se place que sur une leçon : la copie reçoit sa propre fiche, même fichier.
    # Fiches créées et écrites avant les leçons qui les référencent.
    video_map: dict[uuid.UUID, uuid.UUID] = {}
    source_videos = [lesson.video_id for lesson in lessons if lesson.video_id is not None]
    if source_videos:
        for video in await db.scalars(select(Video).where(Video.id.in_(source_videos))):
            if video.bunny_video_id is not None:
                continue
            video_map[video.id] = new_id()
            db.add(
                Video(
                    id=video_map[video.id],
                    owner_id=user.id,
                    tier=video.tier,
                    publish_to_youtube=video.publish_to_youtube,
                    youtube_id=video.youtube_id,
                    storage_key=video.storage_key,
                    status=video.status,
                    duration_s=video.duration_s,
                )
            )
        await db.flush()
    for lesson in lessons:
        db.add(
            LessonModel(
                id=lesson_map[lesson.id],
                module_id=module_map[lesson.module_id],
                course_id=copy.id,
                title=lesson.title,
                type=lesson.type,
                access=lesson.access,
                duration_min=lesson.duration_min,
                summary=lesson.summary,
                content=list(lesson.content),
                video_id=video_map.get(lesson.video_id) if lesson.video_id else None,
                position=lesson.position,
            )
        )
    await db.flush()
    if lesson_map:
        for q in await db.scalars(select(QuizQuestion).where(QuizQuestion.lesson_id.in_(list(lesson_map)))):
            db.add(
                QuizQuestion(
                    id=new_id(),
                    lesson_id=lesson_map[q.lesson_id],
                    prompt=q.prompt,
                    options=list(q.options),
                    answer_index=q.answer_index,
                    explanation=q.explanation,
                    position=q.position,
                )
            )
        for r in await db.scalars(select(Resource).where(Resource.lesson_id.in_(list(lesson_map)))):
            db.add(
                Resource(
                    id=new_id(),
                    lesson_id=lesson_map[r.lesson_id],
                    name=r.name,
                    kind=r.kind,
                    storage_key=r.storage_key,
                    url=r.url,
                    size_bytes=r.size_bytes,
                )
            )
    await db.flush()
    await db.refresh(copy)
    return await draft_out(db, copy)


# ---------- Vidéos ----------


async def create_video(db: AsyncSession, user: User, body: VideoIn) -> VideoOut:
    """Vidéo à placer ensuite sur une leçon (`videoId` dans l'enregistrement du cours)."""
    upload = await ready_upload(db, user, body.upload_id, "video", "uploadId")
    public = body.tier == "public"
    video = Video(
        id=new_id(),
        owner_id=user.id,
        tier=VideoTier.PUBLIC if public else VideoTier.ENROLLED,
        publish_to_youtube=public,
        storage_key=upload.storage_key,
        status=VideoStatus.AWAITING_YOUTUBE if public else VideoStatus.READY,
    )
    db.add(video)
    await db.flush()
    return VideoOut(video_id=video.id, tier=video.tier.value, status=video.status.value)
