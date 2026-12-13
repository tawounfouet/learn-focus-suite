"""Schémas de sortie du catalogue (docs/API.md, section 2). Mêmes noms de champs que la maquette."""

import uuid
from datetime import datetime
from typing import Literal

from app.modules.catalog.models import CourseLevel, CourseStatus, LessonAccess, LessonType
from app.modules.identity.models import UserRole
from app.modules.identity.schemas import CamelModel

CourseSort = Literal["popular", "recent", "rating", "price_asc", "price_desc"]


class PublicUserOut(CamelModel):
    id: uuid.UUID
    first_name: str
    last_name: str
    role: UserRole
    bio: str
    avatar_url: str | None = None


class CourseOut(CamelModel):
    id: uuid.UUID
    slug: str
    title: str
    subtitle: str
    description: str
    category: str
    level: CourseLevel
    tags: list[str]
    objectives: list[str]
    price_cents: int | None
    currency: str
    status: CourseStatus
    instructor_id: uuid.UUID
    cover_url: str
    rating: float | None  # null sous 3 avis visibles
    review_count: int
    created_at: datetime
    updated_at: datetime
    published_at: datetime | None
    scheduled_at: datetime | None = None  # publication souhaitée ou planifiée
    trashed_at: datetime | None = None  # dans la corbeille depuis


class EnrollmentOut(CamelModel):
    id: uuid.UUID
    status: Literal["active", "revoked"]
    enrolled_at: datetime
    completed_at: datetime | None = None
    last_lesson_id: uuid.UUID | None = None


class CourseCardOut(CamelModel):
    """`CourseSummary & LearnerProgress` : la progression est vide tant que l'appelant n'est pas inscrit."""

    course: CourseOut
    instructor: PublicUserOut
    lesson_count: int
    duration_min: int
    learner_count: int
    enrollment: EnrollmentOut | None = None
    progress: int = 0
    completed: int = 0
    next_lesson_id: uuid.UUID | None = None


class CoursePage(CamelModel):
    items: list[CourseCardOut]
    next_cursor: str | None


class LessonOutlineOut(CamelModel):
    id: uuid.UUID
    title: str
    type: LessonType
    access: LessonAccess
    duration_min: int
    completed: bool = False


class ModuleOut(CamelModel):
    id: uuid.UUID
    title: str
    duration_min: int
    lessons: list[LessonOutlineOut]


class CourseDetailOut(CourseCardOut):
    modules: list[ModuleOut]
    lesson_ids: list[uuid.UUID]
