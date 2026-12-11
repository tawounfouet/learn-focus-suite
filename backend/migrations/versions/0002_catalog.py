"""Contenu des cours : courses, modules, videos, lessons, quiz_questions, resources, media_uploads,
trigger de recherche plein texte.

Révision : 0002_catalog
Précédente : 0001_identity
Créée le : 2026-12-08
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002_catalog"
down_revision: str | None = "0001_identity"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ENUMS = {
    "course_level": ("beginner", "intermediate", "advanced"),
    "course_status": ("draft", "review", "published", "archived"),
    "lesson_type": ("video", "reading", "quiz", "exercise"),
    "lesson_access": ("public", "enrolled"),
    "video_tier": ("public", "enrolled", "protected"),
    "video_status": ("uploading", "processing", "awaiting_youtube", "ready", "failed"),
    "resource_kind": ("pdf", "zip", "link"),
    "upload_status": ("pending", "ready"),
}

CATEGORIES = (
    "'Data Science', 'Développement web', 'Design', 'Intelligence artificielle', "
    "'Marketing', 'Cloud', 'Cybersécurité', 'Business'"
)


def _enum(name: str) -> postgresql.ENUM:
    return postgresql.ENUM(*ENUMS[name], name=name, create_type=False)


def _ts() -> postgresql.TIMESTAMP:
    return postgresql.TIMESTAMP(timezone=True)


def upgrade() -> None:
    for name, values in ENUMS.items():
        postgresql.ENUM(*values, name=name).create(op.get_bind(), checkfirst=False)

    op.create_table(
        "courses",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("slug", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("subtitle", sa.Text(), server_default="", nullable=False),
        sa.Column("description", sa.Text(), server_default="", nullable=False),
        sa.Column("category", sa.Text(), nullable=False),
        sa.Column("level", _enum("course_level"), nullable=False),
        sa.Column(
            "tags", postgresql.ARRAY(sa.Text()), server_default=sa.text("'{}'::text[]"), nullable=False
        ),
        sa.Column(
            "objectives", postgresql.ARRAY(sa.Text()), server_default=sa.text("'{}'::text[]"), nullable=False
        ),
        sa.Column("price_cents", sa.Integer(), nullable=True),
        sa.Column("currency", sa.CHAR(length=3), server_default="EUR", nullable=False),
        sa.Column("stripe_tax_code", sa.Text(), nullable=True),
        sa.Column("status", _enum("course_status"), server_default="draft", nullable=False),
        sa.Column("instructor_id", sa.Uuid(), nullable=False),
        sa.Column("cover_key", sa.Text(), nullable=True),
        sa.Column("review_note", sa.Text(), nullable=True),
        sa.Column("revision_requested_at", _ts(), nullable=True),
        sa.Column("rating_avg", sa.Numeric(precision=2, scale=1), nullable=True),
        sa.Column("review_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("search", postgresql.TSVECTOR(), server_default=sa.text("''::tsvector"), nullable=False),
        sa.Column("created_at", _ts(), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", _ts(), server_default=sa.text("now()"), nullable=False),
        sa.Column("published_at", _ts(), nullable=True),
        sa.CheckConstraint(f"category IN ({CATEGORIES})", name=op.f("ck_courses_category_known")),
        sa.CheckConstraint("price_cents >= 0", name=op.f("ck_courses_price_positive")),
        sa.ForeignKeyConstraint(
            ["instructor_id"], ["users.id"], name=op.f("fk_courses_instructor_id_users"), ondelete="RESTRICT"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_courses")),
        sa.UniqueConstraint("slug", name=op.f("uq_courses_slug")),
    )
    op.create_index(op.f("ix_courses_instructor_id"), "courses", ["instructor_id"], unique=False)
    op.create_index("ix_courses_search", "courses", ["search"], unique=False, postgresql_using="gin")
    op.create_index(
        "ix_courses_status_rating", "courses", ["status", sa.literal_column("rating_avg DESC")], unique=False
    )
    op.create_index(op.f("ix_courses_status_category"), "courses", ["status", "category"], unique=False)

    # Recherche plein texte : titre (poids A), sous-titre et tags (poids B), sans accents.
    op.execute(
        """
        CREATE FUNCTION courses_search_update() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            NEW.search :=
                setweight(to_tsvector('french', unaccent(coalesce(NEW.title, ''))), 'A') ||
                setweight(to_tsvector('french', unaccent(coalesce(NEW.subtitle, ''))), 'B') ||
                setweight(to_tsvector('french', unaccent(array_to_string(NEW.tags, ' '))), 'B');
            RETURN NEW;
        END
        $$
        """
    )
    op.execute(
        """
        CREATE TRIGGER courses_search_update
        BEFORE INSERT OR UPDATE OF title, subtitle, tags ON courses
        FOR EACH ROW EXECUTE FUNCTION courses_search_update()
        """
    )

    op.create_table(
        "media_uploads",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("owner_id", sa.Uuid(), nullable=False),
        sa.Column("storage_key", sa.Text(), nullable=False),
        sa.Column("content_type", sa.Text(), nullable=False),
        sa.Column("size_bytes", sa.BigInteger(), nullable=True),
        sa.Column("status", _enum("upload_status"), server_default="pending", nullable=False),
        sa.Column("created_at", _ts(), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(
            ["owner_id"], ["users.id"], name=op.f("fk_media_uploads_owner_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_media_uploads")),
        sa.UniqueConstraint("storage_key", name=op.f("uq_media_uploads_storage_key")),
    )
    op.create_index(op.f("ix_media_uploads_owner_id"), "media_uploads", ["owner_id"], unique=False)

    op.create_table(
        "videos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("owner_id", sa.Uuid(), nullable=False),
        sa.Column("tier", _enum("video_tier"), nullable=False),
        sa.Column("publish_to_youtube", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("youtube_id", sa.Text(), nullable=True),
        sa.Column("storage_key", sa.Text(), nullable=True),
        sa.Column("bunny_video_id", sa.Text(), nullable=True),
        sa.Column("status", _enum("video_status"), server_default="uploading", nullable=False),
        sa.Column("duration_s", sa.Integer(), nullable=True),
        sa.Column("created_at", _ts(), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "(tier = 'public' AND (youtube_id IS NOT NULL"
            " OR (publish_to_youtube AND storage_key IS NOT NULL)))"
            " OR (tier = 'enrolled' AND storage_key IS NOT NULL)"
            " OR (tier = 'protected' AND bunny_video_id IS NOT NULL)",
            name=op.f("ck_videos_source_matches_tier"),
        ),
        sa.ForeignKeyConstraint(
            ["owner_id"], ["users.id"], name=op.f("fk_videos_owner_id_users"), ondelete="RESTRICT"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_videos")),
        sa.UniqueConstraint("bunny_video_id", name=op.f("uq_videos_bunny_video_id")),
    )
    op.create_index(op.f("ix_videos_owner_id"), "videos", ["owner_id"], unique=False)

    op.create_table(
        "modules",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("course_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["course_id"], ["courses.id"], name=op.f("fk_modules_course_id_courses"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_modules")),
        sa.UniqueConstraint(
            "course_id",
            "position",
            deferrable=True,
            initially="DEFERRED",
            name=op.f("uq_modules_course_id_position"),
        ),
        sa.UniqueConstraint("id", "course_id", name=op.f("uq_modules_id_course_id")),
    )

    op.create_table(
        "lessons",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("module_id", sa.Uuid(), nullable=False),
        sa.Column("course_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("type", _enum("lesson_type"), nullable=False),
        sa.Column("access", _enum("lesson_access"), server_default="enrolled", nullable=False),
        sa.Column("duration_min", sa.Integer(), nullable=False),
        sa.Column("summary", sa.Text(), server_default="", nullable=False),
        sa.Column(
            "content",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column("video_id", sa.Uuid(), nullable=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.CheckConstraint("duration_min > 0", name=op.f("ck_lessons_duration_positive")),
        sa.ForeignKeyConstraint(
            ["module_id", "course_id"],
            ["modules.id", "modules.course_id"],
            name=op.f("fk_lessons_module_id_course_id_modules"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["video_id"], ["videos.id"], name=op.f("fk_lessons_video_id_videos"), ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_lessons")),
        sa.UniqueConstraint(
            "module_id",
            "position",
            deferrable=True,
            initially="DEFERRED",
            name=op.f("uq_lessons_module_id_position"),
        ),
        sa.UniqueConstraint("video_id", name=op.f("uq_lessons_video_id")),
    )
    op.create_index(op.f("ix_lessons_course_id"), "lessons", ["course_id"], unique=False)

    op.create_table(
        "quiz_questions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("lesson_id", sa.Uuid(), nullable=False),
        sa.Column("prompt", sa.Text(), nullable=False),
        sa.Column("options", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("answer_index", sa.SmallInteger(), nullable=False),
        sa.Column("explanation", sa.Text(), server_default="", nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.CheckConstraint("answer_index >= 0", name=op.f("ck_quiz_questions_answer_index_positive")),
        sa.ForeignKeyConstraint(
            ["lesson_id"],
            ["lessons.id"],
            name=op.f("fk_quiz_questions_lesson_id_lessons"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_quiz_questions")),
        sa.UniqueConstraint(
            "lesson_id",
            "position",
            deferrable=True,
            initially="DEFERRED",
            name=op.f("uq_quiz_questions_lesson_id_position"),
        ),
    )

    op.create_table(
        "resources",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("lesson_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("kind", _enum("resource_kind"), nullable=False),
        sa.Column("storage_key", sa.Text(), nullable=True),
        sa.Column("url", sa.Text(), nullable=True),
        sa.Column("size_bytes", sa.BigInteger(), nullable=True),
        sa.CheckConstraint("url IS NULL OR url LIKE 'https://%'", name=op.f("ck_resources_url_https")),
        sa.CheckConstraint("(storage_key IS NULL) <> (url IS NULL)", name=op.f("ck_resources_one_source")),
        sa.ForeignKeyConstraint(
            ["lesson_id"], ["lessons.id"], name=op.f("fk_resources_lesson_id_lessons"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_resources")),
    )
    op.create_index(op.f("ix_resources_lesson_id"), "resources", ["lesson_id"], unique=False)


def downgrade() -> None:
    op.drop_table("resources")
    op.drop_table("quiz_questions")
    op.drop_table("lessons")
    op.drop_table("modules")
    op.drop_table("videos")
    op.drop_table("media_uploads")
    op.execute("DROP TRIGGER courses_search_update ON courses")
    op.execute("DROP FUNCTION courses_search_update()")
    op.drop_table("courses")
    for name in ENUMS:
        op.execute(f"DROP TYPE {name}")
