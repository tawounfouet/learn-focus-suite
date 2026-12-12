"""Studio, lot 1 : lecture et écriture d'une leçon seule, sans renvoyer tout le cours."""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError, not_found
from app.modules.catalog.models import Course, CourseStatus, Lesson
from app.modules.catalog.service import ensure_owner
from app.modules.identity.models import User
from app.modules.instructor.schemas import LessonIn
from app.modules.instructor.service import apply_lesson, draft_out, utcnow
from app.modules.studio.schemas import StudioCourseRef, StudioLessonOut, StudioModuleRef


async def _lesson_and_course(
    db: AsyncSession, user: User, lesson_id: uuid.UUID, *, lock: bool = False
) -> tuple[Lesson, Course]:
    lesson = await db.get(Lesson, lesson_id)
    if lesson is None:
        raise not_found("Leçon")
    course = await db.get(Course, lesson.course_id, with_for_update=lock)
    if course is None:
        raise not_found("Leçon")
    ensure_owner(course, user)  # 404 : rien n'est révélé des cours des autres
    return lesson, course


async def _out(db: AsyncSession, course: Course, lesson_id: uuid.UUID) -> StudioLessonOut:
    draft = await draft_out(db, course)
    flat = [(m, mi, li, lesson) for mi, m in enumerate(draft.modules) for li, lesson in enumerate(m.lessons)]
    index = next(i for i, (_, _, _, lesson) in enumerate(flat) if lesson.id == lesson_id)
    module, module_index, lesson_index, lesson = flat[index]
    return StudioLessonOut(
        course=StudioCourseRef(
            id=course.id,
            slug=course.slug,
            title=course.title,
            status=course.status,
            updated_at=course.updated_at,
        ),
        module=StudioModuleRef(id=module.id, title=module.title, position=module_index + 1),
        lesson=lesson,
        position=lesson_index + 1,
        previous_lesson_id=flat[index - 1][3].id if index > 0 else None,
        next_lesson_id=flat[index + 1][3].id if index + 1 < len(flat) else None,
    )


async def get_lesson(db: AsyncSession, user: User, lesson_id: uuid.UUID) -> StudioLessonOut:
    lesson, course = await _lesson_and_course(db, user, lesson_id)
    return await _out(db, course, lesson.id)


async def update_lesson(
    db: AsyncSession, user: User, lesson_id: uuid.UUID, body: LessonIn
) -> StudioLessonOut:
    """Mêmes règles que l'enregistrement du cours : un cours en modération ne se modifie pas ; un
    cours publié reste publié (R10)."""
    lesson, course = await _lesson_and_course(db, user, lesson_id, lock=True)
    if course.status is CourseStatus.REVIEW:
        raise ApiError(
            "course_in_review",
            409,
            "Ce cours est en cours de modération : attendez la décision pour le modifier.",
        )
    await apply_lesson(db, user, lesson, body)
    course.updated_at = utcnow()
    await db.flush()
    await db.refresh(course)
    return await _out(db, course, lesson.id)
