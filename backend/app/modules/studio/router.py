"""Routes du Studio (docs/STUDIO.md, section 7)."""

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Query, status

from app.core.db import DbSession
from app.core.errors import validation_error
from app.core.rate_limit import limiter
from app.modules.catalog.models import LessonAccess
from app.modules.identity.deps import InstructorAuth
from app.modules.instructor.schemas import CourseDraftOut, LessonIn
from app.modules.notifications.service import NotifierDep
from app.modules.studio import lifecycle, service
from app.modules.studio.schemas import (
    BulkOut,
    CourseBulkIn,
    CourseSort,
    CourseTab,
    LessonBulkIn,
    LessonTab,
    SearchOut,
    StudioCoursePage,
    StudioLessonOut,
    StudioLessonPage,
)

router = APIRouter(prefix="/studio", tags=["Studio"])
PAGE_SIZES = (10, 25, 50, 100)


def _check_page_size(page_size: int) -> None:
    # Un Literal ne convertit pas les paramètres d'URL : contrôle explicite.
    if page_size not in PAGE_SIZES:
        raise validation_error("Taille de page : 10, 25, 50 ou 100.", "pageSize")


@router.get("/lessons/{lesson_id}", response_model=StudioLessonOut)
async def get_lesson(lesson_id: uuid.UUID, auth: InstructorAuth, db: DbSession) -> StudioLessonOut:
    return await service.get_lesson(db, auth.user, lesson_id)


@router.put("/lessons/{lesson_id}", response_model=StudioLessonOut)
async def update_lesson(
    lesson_id: uuid.UUID, body: LessonIn, auth: InstructorAuth, db: DbSession
) -> StudioLessonOut:
    """Enregistre la leçon (titre, type, accès, durée, résumé, contenu, quiz, ressources, vidéo).
    Les champs absents gardent leur valeur ; `id` est ignoré."""
    return await service.update_lesson(db, auth.user, lesson_id, body)


@router.get("/courses", response_model=StudioCoursePage)
async def list_courses(
    auth: InstructorAuth,
    db: DbSession,
    tab: CourseTab = "all",
    q: Annotated[str | None, Query(max_length=100)] = None,
    category: Annotated[str | None, Query(max_length=60)] = None,
    instructor_id: Annotated[uuid.UUID | None, Query(alias="instructorId")] = None,
    sort: CourseSort = "updated",
    order: Literal["asc", "desc"] = "desc",
    page: Annotated[int, Query(ge=1, le=1000)] = 1,
    page_size: Annotated[int, Query(alias="pageSize")] = 25,
) -> StudioCoursePage:
    """Cours du formateur (tous pour un admin), avec les compteurs par statut."""
    _check_page_size(page_size)
    return await service.list_courses(
        db,
        auth.user,
        tab=tab,
        q=q,
        category=category,
        instructor_id=instructor_id,
        sort=sort,
        order=order,
        page=page,
        page_size=page_size,
    )


@router.post("/courses/bulk", response_model=BulkOut)
async def bulk_courses(body: CourseBulkIn, auth: InstructorAuth, db: DbSession) -> BulkOut:
    """Actions groupées : archiver, désarchiver, changer de catégorie. Résultat cours par cours."""
    return await service.bulk_courses(db, auth.user, body)


@router.get("/lessons", response_model=StudioLessonPage)
async def list_lessons(
    auth: InstructorAuth,
    db: DbSession,
    tab: LessonTab = "all",
    q: Annotated[str | None, Query(max_length=100)] = None,
    course_id: Annotated[uuid.UUID | None, Query(alias="courseId")] = None,
    access: LessonAccess | None = None,
    page: Annotated[int, Query(ge=1, le=1000)] = 1,
    page_size: Annotated[int, Query(alias="pageSize")] = 25,
) -> StudioLessonPage:
    _check_page_size(page_size)
    return await service.list_lessons(
        db, auth.user, tab=tab, q=q, course_id=course_id, access=access, page=page, page_size=page_size
    )


@router.post("/lessons/bulk", response_model=BulkOut)
async def bulk_lessons(body: LessonBulkIn, auth: InstructorAuth, db: DbSession) -> BulkOut:
    """Action groupée : accès (aperçu gratuit ou inscrits). Résultat leçon par leçon."""
    return await service.bulk_lessons(db, auth.user, body)


@router.get("/search", response_model=SearchOut)
async def search(
    auth: InstructorAuth, db: DbSession, q: Annotated[str, Query(min_length=1, max_length=100)]
) -> SearchOut:
    """Recherche globale du Studio (barre supérieure)."""
    await limiter.hit(f"studio-search:{auth.user.id}", limit=120, window_s=60)
    return await service.search(db, auth.user, q)


# ---------- Planification et corbeille (lot 3) ----------


@router.post("/courses/{course_id}/publish-now", response_model=CourseDraftOut)
async def publish_now(
    course_id: uuid.UUID, auth: InstructorAuth, db: DbSession, notifier: NotifierDep
) -> CourseDraftOut:
    """Publie tout de suite un cours planifié (déjà validé par la modération)."""
    return await lifecycle.publish_now(db, auth.user, course_id, notifier)


@router.post("/courses/{course_id}/unschedule", response_model=CourseDraftOut)
async def unschedule(course_id: uuid.UUID, auth: InstructorAuth, db: DbSession) -> CourseDraftOut:
    """Annule la planification : le cours repasse en brouillon, à resoumettre."""
    return await lifecycle.unschedule(db, auth.user, course_id)


@router.post("/courses/{course_id}/trash", response_model=CourseDraftOut)
async def trash(course_id: uuid.UUID, auth: InstructorAuth, db: DbSession) -> CourseDraftOut:
    """Brouillon ou cours archivé à la corbeille, restaurable 30 jours."""
    return await lifecycle.trash(db, auth.user, course_id)


@router.post("/courses/{course_id}/restore", response_model=CourseDraftOut)
async def restore(course_id: uuid.UUID, auth: InstructorAuth, db: DbSession) -> CourseDraftOut:
    return await lifecycle.restore(db, auth.user, course_id)


@router.delete("/courses/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_course(course_id: uuid.UUID, auth: InstructorAuth, db: DbSession) -> None:
    """Suppression définitive d'un cours de la corbeille qui n'a jamais eu d'inscrit ni de paiement."""
    await lifecycle.delete_course(db, auth.user, course_id)
