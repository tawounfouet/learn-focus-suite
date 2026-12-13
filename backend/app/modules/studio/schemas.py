"""Schémas du Studio (docs/STUDIO.md)."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import Field

from app.modules.catalog.models import CourseStatus, LessonAccess, LessonType
from app.modules.catalog.schemas import CourseOut, PublicUserOut
from app.modules.identity.schemas import CamelModel
from app.modules.instructor.schemas import LessonDraftOut


class StudioCourseRef(CamelModel):
    id: uuid.UUID
    slug: str
    title: str
    status: CourseStatus
    updated_at: datetime


class StudioModuleRef(CamelModel):
    id: uuid.UUID
    title: str
    position: int  # à partir de 1


class StudioLessonOut(CamelModel):
    """Leçon complète pour l'éditeur : contenu (images avec clé et URL signée), quiz avec les bonnes
    réponses, ressources, vidéo ; et son contexte dans le programme."""

    course: StudioCourseRef
    module: StudioModuleRef
    lesson: LessonDraftOut
    position: int  # dans le module, à partir de 1
    previous_lesson_id: uuid.UUID | None
    next_lesson_id: uuid.UUID | None


# ---------- Listes (lot 2) ----------

CourseTab = Literal["all", "published", "scheduled", "draft", "review", "archived", "trash"]
CourseSort = Literal["updated", "title", "learners", "created"]
LessonTab = Literal["all", "video", "reading", "quiz", "exercise"]


class StudioCourseRow(CamelModel):
    course: CourseOut
    instructor: PublicUserOut
    lesson_count: int
    learner_count: int
    revenue_cents: int  # hors taxes, paiements encore payés
    review_note: str | None = None  # motif du dernier refus de modération
    revision_requested_at: datetime | None = None  # revue facultative demandée (cours publié)


class StudioCoursePage(CamelModel):
    items: list[StudioCourseRow]
    total: int  # avec les filtres
    counts: dict[str, int]  # par onglet de statut, filtres sauf statut et recherche
    page: int
    page_size: int


class StudioLessonRow(CamelModel):
    id: uuid.UUID
    title: str
    type: LessonType
    access: LessonAccess
    duration_min: int
    has_video: bool
    quiz_count: int
    course: StudioCourseRef
    module: StudioModuleRef
    position: int


class StudioLessonPage(CamelModel):
    items: list[StudioLessonRow]
    total: int
    counts: dict[str, int]  # par type
    page: int
    page_size: int


class CourseBulkIn(CamelModel):
    ids: list[uuid.UUID] = Field(min_length=1, max_length=100)
    action: Literal["archive", "unarchive", "set_category", "trash", "restore", "delete"]
    category: str | None = None


class LessonBulkIn(CamelModel):
    ids: list[uuid.UUID] = Field(min_length=1, max_length=200)
    action: Literal["set_access"]
    access: LessonAccess


class BulkResult(CamelModel):
    id: uuid.UUID
    ok: bool
    code: str | None = None
    message: str | None = None


class BulkOut(CamelModel):
    results: list[BulkResult]
    done: int
    failed: int


SearchKind = Literal["course", "lesson", "user", "certificate", "payment"]


class SearchHit(CamelModel):
    kind: SearchKind
    id: str
    title: str
    subtitle: str
    href: str  # adresse du front


class SearchOut(CamelModel):
    hits: list[SearchHit]
