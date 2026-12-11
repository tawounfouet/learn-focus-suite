"""Schémas de l'apprentissage (docs/API.md, sections 2 et 3). Mêmes noms de champs que la maquette."""

import uuid
from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import Field

from app.modules.catalog.models import ResourceKind, VideoTier
from app.modules.catalog.schemas import LessonOutlineOut, PublicUserOut
from app.modules.identity.schemas import CamelModel


class EnrollmentCreatedOut(CamelModel):
    id: uuid.UUID
    course_id: uuid.UUID
    status: Literal["active", "revoked"]
    enrolled_at: datetime


class QuizQuestionOut(CamelModel):
    """Question sans la bonne réponse : la correction se fait côté serveur."""

    id: uuid.UUID
    prompt: str
    options: list[str]


class ResourceOut(CamelModel):
    id: uuid.UUID
    name: str
    kind: ResourceKind
    url: str
    size_bytes: int | None = None


class LessonVideoOut(CamelModel):
    tier: VideoTier
    duration_s: int | None = None


class LessonOut(LessonOutlineOut):
    course_id: uuid.UUID
    module_id: uuid.UUID
    summary: str
    # Blocs de la maquette : heading | paragraph | list | code | callout.
    content: list[dict[str, Any]]
    quiz: list[QuizQuestionOut]
    resources: list[ResourceOut]
    video: LessonVideoOut | None = None
    prev_lesson_id: uuid.UUID | None = None
    next_lesson_id: uuid.UUID | None = None


class PublicPlaybackOut(CamelModel):
    tier: Literal["public"]
    youtube_id: str


class EnrolledPlaybackOut(CamelModel):
    tier: Literal["enrolled"]
    url: str
    expires_at: datetime


PlaybackOut = Annotated[PublicPlaybackOut | EnrolledPlaybackOut, Field(discriminator="tier")]


class LastLessonIn(CamelModel):
    lesson_id: uuid.UUID


class QuizAnswerIn(CamelModel):
    question_id: uuid.UUID
    option_index: int = Field(ge=0)


class QuizAttemptIn(CamelModel):
    answers: list[QuizAnswerIn] = Field(max_length=200)


class QuizResultOut(CamelModel):
    question_id: uuid.UUID
    correct: bool
    answer_index: int
    explanation: str


class QuizAttemptOut(CamelModel):
    """Seule réponse de l'API qui révèle les bonnes réponses, après une tentative."""

    score: int
    total: int
    results: list[QuizResultOut]


class CompletionIn(CamelModel):
    completed: bool


class CompletionOut(CamelModel):
    progress: int
    completed: int
    next_lesson_id: uuid.UUID | None = None
    # Vrai seulement à l'instant où le cours vient d'être terminé.
    course_completed: bool
    # Certificat émis (ou retrouvé) à l'instant de l'achèvement.
    certificate_id: uuid.UUID | None = None


class CertificateCourseOut(CamelModel):
    id: uuid.UUID
    title: str


class CertificateOut(CamelModel):
    """`GET /me/certificates` (liste) et base de `GET /certificates/{id}`."""

    id: uuid.UUID
    code: str
    issued_at: datetime
    revoked: bool
    course: CertificateCourseOut
    instructor: PublicUserOut
    duration_min: int


class CertificateDetailOut(CertificateOut):
    holder: PublicUserOut
    verify_url: str


class CertificateVerificationOut(CamelModel):
    """Vérification publique : aucune autre donnée personnelle que le nom du titulaire."""

    valid: bool
    revoked: bool
    holder_name: str
    course_title: str
    issued_at: datetime


# ---------- Tableau de bord apprenant ----------


class DashboardOverviewOut(CamelModel):
    in_progress: int
    completed: int
    # Moyenne arrondie des pourcentages des cours en cours.
    average_progress: int
    minutes_this_month: int
    # Évolution en % par rapport à la même période du mois précédent ; null si rien à comparer.
    minutes_trend: int | None
    # Jours consécutifs d'activité, dans le fuseau de l'utilisateur (R7).
    streak: int
    certificates: int


class MonthlyHoursOut(CamelModel):
    month: str = Field(pattern=r"^\d{4}-\d{2}$")
    hours: float


class DashboardOut(CamelModel):
    overview: DashboardOverviewOut
    # Six derniers mois, du plus ancien au mois en cours (fuseau de l'utilisateur).
    monthly_hours: list[MonthlyHoursOut]
