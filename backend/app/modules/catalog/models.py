"""Tables du contenu des cours : courses, modules, lessons, videos, quiz_questions, resources,
media_uploads (voir docs/DATA_MODEL.md)."""

import uuid
from datetime import datetime
from decimal import Decimal
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, CHAR, JSONB, TSVECTOR
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.ids import new_id
from app.core.types import pg_enum

# Les 8 catégories de la maquette (src/domain/types.ts). En ajouter une demande une migration.
CATEGORIES: tuple[str, ...] = (
    "Data Science",
    "Développement web",
    "Design",
    "Intelligence artificielle",
    "Marketing",
    "Cloud",
    "Cybersécurité",
    "Business",
)
_CATEGORY_SQL = ", ".join("'" + c + "'" for c in CATEGORIES)


class CourseLevel(StrEnum):
    BEGINNER = "beginner"
    INTERMEDIATE = "intermediate"
    ADVANCED = "advanced"


class CourseStatus(StrEnum):
    DRAFT = "draft"
    REVIEW = "review"
    SCHEDULED = "scheduled"  # validé par la modération, publié à `scheduled_at` par la tâche de fond
    PUBLISHED = "published"
    ARCHIVED = "archived"


class LessonType(StrEnum):
    VIDEO = "video"
    READING = "reading"
    QUIZ = "quiz"
    EXERCISE = "exercise"


class LessonAccess(StrEnum):
    PUBLIC = "public"
    ENROLLED = "enrolled"


class VideoTier(StrEnum):
    PUBLIC = "public"
    ENROLLED = "enrolled"
    PROTECTED = "protected"


class VideoStatus(StrEnum):
    UPLOADING = "uploading"
    PROCESSING = "processing"
    AWAITING_YOUTUBE = "awaiting_youtube"
    READY = "ready"
    FAILED = "failed"


class ResourceKind(StrEnum):
    PDF = "pdf"
    ZIP = "zip"
    LINK = "link"


class UploadStatus(StrEnum):
    PENDING = "pending"
    READY = "ready"


class Course(Base):
    __tablename__ = "courses"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    slug: Mapped[str] = mapped_column(Text, unique=True)
    title: Mapped[str] = mapped_column(Text)
    subtitle: Mapped[str] = mapped_column(Text, server_default="")
    description: Mapped[str] = mapped_column(Text, server_default="")
    category: Mapped[str] = mapped_column(Text)
    level: Mapped[CourseLevel] = mapped_column(pg_enum(CourseLevel, "course_level"))
    tags: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'::text[]"))
    objectives: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'::text[]"))
    price_cents: Mapped[int | None] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(CHAR(3), server_default="EUR")
    stripe_tax_code: Mapped[str | None] = mapped_column(Text)
    status: Mapped[CourseStatus] = mapped_column(
        pg_enum(CourseStatus, "course_status"), server_default=CourseStatus.DRAFT.value
    )
    instructor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    cover_key: Mapped[str | None] = mapped_column(Text)
    review_note: Mapped[str | None] = mapped_column(Text)
    revision_requested_at: Mapped[datetime | None]
    rating_avg: Mapped[Decimal | None] = mapped_column(Numeric(2, 1))
    review_count: Mapped[int] = mapped_column(Integer, server_default="0")
    # Mis à jour par le trigger `courses_search_update` (configuration french + unaccent).
    search: Mapped[Any] = mapped_column(TSVECTOR, server_default=text("''::tsvector"))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now())
    published_at: Mapped[datetime | None]
    # Publication souhaitée (brouillon, modération) ou planifiée (statut `scheduled`).
    scheduled_at: Mapped[datetime | None]
    # Corbeille : restaurable 30 jours, puis supprimé (jamais d'inscrit) ou archivé.
    trashed_at: Mapped[datetime | None]

    __table_args__ = (
        CheckConstraint(f"category IN ({_CATEGORY_SQL})", name="category_known"),
        CheckConstraint("price_cents >= 0", name="price_positive"),
        Index(None, "status", "category"),
        Index("ix_courses_status_rating", "status", text("rating_avg DESC")),
        Index("ix_courses_scheduled", "scheduled_at", postgresql_where=text("status = 'scheduled'")),
        Index("ix_courses_trashed", "trashed_at", postgresql_where=text("trashed_at IS NOT NULL")),
        Index("ix_courses_search", "search", postgresql_using="gin"),
    )


class Module(Base):
    __tablename__ = "modules"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    course_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"))
    title: Mapped[str] = mapped_column(Text)
    position: Mapped[int] = mapped_column(Integer)

    __table_args__ = (
        # Différée : permet de réordonner les modules dans une même transaction.
        UniqueConstraint("course_id", "position", deferrable=True, initially="DEFERRED"),
        # Cible de la clé étrangère composite de `lessons`.
        UniqueConstraint("id", "course_id"),
    )


class Video(Base):
    __tablename__ = "videos"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), index=True)
    tier: Mapped[VideoTier] = mapped_column(pg_enum(VideoTier, "video_tier"))
    publish_to_youtube: Mapped[bool] = mapped_column(Boolean, server_default="false")
    youtube_id: Mapped[str | None] = mapped_column(Text)
    storage_key: Mapped[str | None] = mapped_column(Text)
    bunny_video_id: Mapped[str | None] = mapped_column(Text, unique=True)
    status: Mapped[VideoStatus] = mapped_column(
        pg_enum(VideoStatus, "video_status"), server_default=VideoStatus.UPLOADING.value
    )
    duration_s: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    __table_args__ = (
        CheckConstraint(
            "(tier = 'public' AND (youtube_id IS NOT NULL"
            " OR (publish_to_youtube AND storage_key IS NOT NULL)))"
            " OR (tier = 'enrolled' AND storage_key IS NOT NULL)"
            " OR (tier = 'protected' AND bunny_video_id IS NOT NULL)",
            name="source_matches_tier",
        ),
    )


class Lesson(Base):
    __tablename__ = "lessons"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    module_id: Mapped[uuid.UUID]
    course_id: Mapped[uuid.UUID] = mapped_column(index=True)
    title: Mapped[str] = mapped_column(Text)
    type: Mapped[LessonType] = mapped_column(pg_enum(LessonType, "lesson_type"))
    access: Mapped[LessonAccess] = mapped_column(
        pg_enum(LessonAccess, "lesson_access"), server_default=LessonAccess.ENROLLED.value
    )
    duration_min: Mapped[int] = mapped_column(Integer)
    summary: Mapped[str] = mapped_column(Text, server_default="")
    content: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, server_default=text("'[]'::jsonb"))
    video_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("videos.id", ondelete="SET NULL"), unique=True
    )
    position: Mapped[int] = mapped_column(Integer)

    __table_args__ = (
        # Une leçon ne peut pas pointer vers le module d'un autre cours.
        ForeignKeyConstraint(
            ["module_id", "course_id"],
            ["modules.id", "modules.course_id"],
            ondelete="CASCADE",
        ),
        UniqueConstraint("module_id", "position", deferrable=True, initially="DEFERRED"),
        CheckConstraint("duration_min > 0", name="duration_positive"),
    )


class QuizQuestion(Base):
    __tablename__ = "quiz_questions"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    lesson_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("lessons.id", ondelete="CASCADE"))
    prompt: Mapped[str] = mapped_column(Text)
    options: Mapped[list[str]] = mapped_column(JSONB)
    # Jamais sérialisé vers un apprenant : la correction se fait côté serveur.
    answer_index: Mapped[int] = mapped_column(SmallInteger)
    explanation: Mapped[str] = mapped_column(Text, server_default="")
    position: Mapped[int] = mapped_column(Integer)

    __table_args__ = (
        UniqueConstraint("lesson_id", "position", deferrable=True, initially="DEFERRED"),
        CheckConstraint("answer_index >= 0", name="answer_index_positive"),
    )


class Resource(Base):
    __tablename__ = "resources"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    lesson_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("lessons.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(Text)
    kind: Mapped[ResourceKind] = mapped_column(pg_enum(ResourceKind, "resource_kind"))
    storage_key: Mapped[str | None] = mapped_column(Text)
    url: Mapped[str | None] = mapped_column(Text)
    size_bytes: Mapped[int | None] = mapped_column(BigInteger)

    __table_args__ = (
        CheckConstraint("(storage_key IS NULL) <> (url IS NULL)", name="one_source"),
        CheckConstraint("url IS NULL OR url LIKE 'https://%'", name="url_https"),
    )


class MediaUpload(Base):
    """Dépôt d'un fichier par URL pré-signée : `pending` à la création, `ready` après vérification."""

    __tablename__ = "media_uploads"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    storage_key: Mapped[str] = mapped_column(Text, unique=True)
    content_type: Mapped[str] = mapped_column(Text)
    size_bytes: Mapped[int | None] = mapped_column(BigInteger)
    status: Mapped[UploadStatus] = mapped_column(
        pg_enum(UploadStatus, "upload_status"), server_default=UploadStatus.PENDING.value
    )
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    # Usage du fichier (avatar, couverture, ressource, vidéo), nom d'origine et, pour un dépôt en
    # plusieurs parties, l'identifiant S3 nécessaire pour le terminer ou l'abandonner.
    purpose: Mapped[str] = mapped_column(Text, server_default="resource")
    file_name: Mapped[str] = mapped_column(Text, server_default="")
    multipart_upload_id: Mapped[str | None] = mapped_column(Text)

    __table_args__ = (
        CheckConstraint("purpose IN ('avatar', 'cover', 'image', 'resource', 'video')", name="purpose_known"),
        Index("ix_media_uploads_pending", "created_at", postgresql_where=text("status = 'pending'")),
    )
