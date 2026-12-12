"""Schémas de l'éditeur de cours (docs/API.md, section 4). Même forme que le `CourseDraft` de la maquette.

Dans le corps d'un enregistrement, un élément avec `id` est mis à jour, un élément sans `id` est créé,
et un élément existant absent de la liste est supprimé. Les champs facultatifs d'une leçon (`summary`,
`content`, `quiz`, `resources`, `videoId`) laissés absents conservent leur valeur.
"""

import json
import uuid
from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import Field, StringConstraints, field_validator, model_validator

from app.modules.catalog.models import CATEGORIES, CourseLevel, LessonAccess, LessonType, ResourceKind
from app.modules.catalog.schemas import CourseCardOut, CourseOut, PublicUserOut
from app.modules.identity.schemas import CamelModel

Text120 = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=120)]
BLOCK_TYPES = {"heading", "paragraph", "list", "code", "callout"}
CONTENT_MAX_BYTES = 100_000


class QuizQuestionIn(CamelModel):
    id: uuid.UUID | None = None
    prompt: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=500)]
    options: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]] = (
        Field(min_length=2, max_length=6)
    )
    answer_index: int = Field(ge=0)
    explanation: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] = ""

    @model_validator(mode="after")
    def _answer_in_options(self) -> "QuizQuestionIn":
        if self.answer_index >= len(self.options):
            raise ValueError("La bonne réponse doit désigner une des options.")
        return self


class ResourceIn(CamelModel):
    id: uuid.UUID | None = None
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    kind: ResourceKind
    # Lien externe, ou fichier déposé (POST /uploads, usage « resource ») ; une ressource
    # existante sans l'un ni l'autre garde sa source.
    url: Annotated[str, StringConstraints(pattern=r"^https://", max_length=2000)] | None = None
    upload_id: uuid.UUID | None = None


class LessonIn(CamelModel):
    id: uuid.UUID | None = None
    title: Text120
    type: LessonType
    access: LessonAccess | None = None  # absent : inchangé (Inscrits pour une nouvelle leçon)
    duration_min: int = Field(ge=1, le=600)
    summary: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None
    content: list[dict[str, Any]] | None = Field(default=None, max_length=200)
    quiz: list[QuizQuestionIn] | None = Field(default=None, max_length=50)
    resources: list[ResourceIn] | None = Field(default=None, max_length=20)
    video_id: uuid.UUID | None = None
    # Distingue « videoId absent » (inchangé) de « videoId: null » (vidéo retirée).
    remove_video: bool = False

    @field_validator("content")
    @classmethod
    def _content_blocks(cls, blocks: list[dict[str, Any]] | None) -> list[dict[str, Any]] | None:
        if blocks is None:
            return None
        for block in blocks:
            if block.get("type") not in BLOCK_TYPES:
                raise ValueError("Bloc de contenu inconnu.")
        if len(json.dumps(blocks, ensure_ascii=False).encode()) > CONTENT_MAX_BYTES:
            raise ValueError("Contenu trop long (100 Ko au plus).")
        return blocks

    @model_validator(mode="before")
    @classmethod
    def _explicit_null_video(cls, data: Any) -> Any:
        if isinstance(data, dict) and "videoId" in data and data["videoId"] is None:
            return {**data, "removeVideo": True}
        return data


class ModuleIn(CamelModel):
    id: uuid.UUID | None = None
    title: Text120
    lessons: list[LessonIn] = Field(max_length=50)


class CourseDraftIn(CamelModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=100)]
    subtitle: Annotated[str, StringConstraints(strip_whitespace=True, max_length=140)] = ""
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=50, max_length=2000)]
    category: str
    level: CourseLevel
    tags: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]] = Field(
        default_factory=list, max_length=8
    )
    objectives: list[Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]] = Field(
        default_factory=list, max_length=6
    )
    # Prix TTC en centimes ; null ou 0 : cours gratuit (R13). 999 € au plus.
    price_cents: int | None = Field(default=None, ge=0, le=99_900)
    # Image déposée (POST /uploads, usage « cover ») ; null : couverture par défaut ; absent : inchangée.
    cover_upload_id: uuid.UUID | None = None
    modules: list[ModuleIn] = Field(min_length=1, max_length=30)

    @field_validator("category")
    @classmethod
    def _known_category(cls, value: str) -> str:
        if value not in CATEGORIES:
            raise ValueError("Catégorie inconnue.")
        return value


# ---------- Sorties ----------


class QuizQuestionOut(CamelModel):
    id: uuid.UUID
    prompt: str
    options: list[str]
    answer_index: int  # le formateur voit la bonne réponse
    explanation: str


class ResourceOut(CamelModel):
    id: uuid.UUID
    name: str
    kind: ResourceKind
    url: str | None = None
    has_file: bool


class LessonVideoOut(CamelModel):
    id: uuid.UUID
    tier: Literal["public", "enrolled", "protected"]
    status: Literal["uploading", "processing", "awaiting_youtube", "ready", "failed"]
    youtube_id: str | None = None


class LessonDraftOut(CamelModel):
    id: uuid.UUID
    title: str
    type: LessonType
    access: LessonAccess
    duration_min: int
    summary: str
    content: list[dict[str, Any]]
    quiz: list[QuizQuestionOut]
    resources: list[ResourceOut]
    video_id: uuid.UUID | None = None
    video: LessonVideoOut | None = None


class ModuleDraftOut(CamelModel):
    id: uuid.UUID
    title: str
    lessons: list[LessonDraftOut]


class CourseDraftOut(CamelModel):
    course: CourseOut
    review_note: str | None = None
    revision_requested_at: datetime | None = None
    modules: list[ModuleDraftOut]


class InstructorCourseOut(CourseCardOut):
    completion_rate: int
    revenue_cents: int  # hors taxes ; paiements au jalon J4
    review_note: str | None = None
    revision_requested_at: datetime | None = None


# ---------- Apprenants ----------

StudentStatus = Literal["active", "inactive", "completed"]


class StudentUserOut(PublicUserOut):
    email: str


class StudentCourseOut(CamelModel):
    id: uuid.UUID
    title: str


class StudentOut(CamelModel):
    enrollment_id: uuid.UUID
    user: StudentUserOut
    course: StudentCourseOut
    progress: int
    enrolled_at: datetime
    last_activity_at: datetime
    status: StudentStatus


class StudentPage(CamelModel):
    items: list[StudentOut]
    next_cursor: str | None


class MessageIn(CamelModel):
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=2000)]


# ---------- Tableau de bord et statistiques ----------


class InstructorOverviewOut(CamelModel):
    total_courses: int
    published_courses: int
    total_learners: int
    active_learners: int  # actifs depuis 30 jours
    average_rating: float | None
    revenue_cents: int  # hors taxes ; paiements au jalon J4
    revenue_in_period_cents: int
    completion_rate: int


class InstructorMonthOut(CamelModel):
    month: str
    enrollments: int
    completions: int
    revenue_cents: int


class CommentLessonOut(CamelModel):
    id: uuid.UUID
    title: str
    course_id: uuid.UUID


class RecentCommentOut(CamelModel):
    id: uuid.UUID
    body: str
    created_at: datetime
    author: PublicUserOut
    lesson: CommentLessonOut


class InstructorDashboardOut(CamelModel):
    overview: InstructorOverviewOut
    monthly: list[InstructorMonthOut]
    courses: list[InstructorCourseOut]
    recent_comments: list[RecentCommentOut]


class InstructorTotalsOut(CamelModel):
    enrollments: int
    completions: int
    revenue_cents: int


class DistributionBucketOut(CamelModel):
    label: str
    count: int


class CourseStatsOut(CamelModel):
    id: uuid.UUID
    title: str
    learners: int
    completion_rate: int
    rating: float | None
    revenue_cents: int


class InstructorAnalyticsOut(CamelModel):
    monthly: list[InstructorMonthOut]
    totals: InstructorTotalsOut
    distribution: list[DistributionBucketOut]
    per_course: list[CourseStatsOut]


# ---------- Vidéos ----------


class VideoIn(CamelModel):
    """Vidéo déposée (POST /uploads, usage « video »). Public : l'équipe LearnHub la publiera sur
    YouTube et l'admin renseignera son identifiant en modération."""

    tier: Literal["enrolled", "public"]
    upload_id: uuid.UUID
    publish_to_youtube: bool = False

    @model_validator(mode="after")
    def _public_goes_to_youtube(self) -> "VideoIn":
        if self.tier == "public" and not self.publish_to_youtube:
            raise ValueError("Une vidéo publique est publiée sur YouTube : cochez la case.")
        return self


class VideoOut(CamelModel):
    video_id: uuid.UUID
    tier: Literal["public", "enrolled", "protected"]
    status: Literal["uploading", "processing", "awaiting_youtube", "ready", "failed"]
