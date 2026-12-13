"""Catalogue : cours, modules, leçons, questions, ressources, vidéos, dépôts (docs/BACKOFFICE.md, 8.2)."""

from typing import Any

from sqlalchemy import func, select
from starlette.requests import Request

from app.backoffice import backoffice_sessionmaker
from app.backoffice.views.base import (
    ChoiceFilter,
    ReadOnlyView,
    bool_filter,
    details_link,
    enum_filter,
    euros,
    excerpt,
    json_full,
    json_summary,
    null_filter,
)
from app.modules.catalog.models import (
    CATEGORIES,
    Course,
    CourseLevel,
    CourseStatus,
    Lesson,
    LessonAccess,
    LessonType,
    MediaUpload,
    Module,
    QuizQuestion,
    Resource,
    ResourceKind,
    UploadStatus,
    Video,
    VideoStatus,
    VideoTier,
)

COURSE_STATUS = {
    CourseStatus.DRAFT: "Brouillon",
    CourseStatus.REVIEW: "En révision",
    CourseStatus.SCHEDULED: "Planifié",
    CourseStatus.PUBLISHED: "Publié",
    CourseStatus.ARCHIVED: "Archivé",
}
LEVELS = {
    CourseLevel.BEGINNER: "Débutant",
    CourseLevel.INTERMEDIATE: "Intermédiaire",
    CourseLevel.ADVANCED: "Avancé",
}
LESSON_TYPES = {
    LessonType.VIDEO: "Vidéo",
    LessonType.READING: "Lecture",
    LessonType.QUIZ: "Quiz",
    LessonType.EXERCISE: "Exercice",
}
ACCESS = {LessonAccess.PUBLIC: "Aperçu gratuit", LessonAccess.ENROLLED: "Inscrits"}


class CourseAdmin(ReadOnlyView, model=Course):
    name = "Cours"
    name_plural = "Cours"
    icon = "fa-solid fa-book"
    category = "Catalogue"
    # Index de recherche plein texte : sans intérêt à l'écran.
    column_details_exclude_list = [Course.search]
    column_list = [
        Course.title,
        Course.slug,
        Course.instructor_id,
        Course.status,
        Course.price_cents,
        Course.rating_avg,
        Course.review_count,
        Course.published_at,
        Course.updated_at,
    ]
    column_labels = {
        Course.title: "Titre",
        Course.slug: "Adresse",
        Course.instructor_id: "Formateur",
        Course.status: "Statut",
        Course.price_cents: "Prix TTC",
        Course.rating_avg: "Note",
        Course.review_count: "Avis",
        Course.published_at: "Publié le",
        Course.updated_at: "Modifié le",
        Course.scheduled_at: "Publication planifiée",
        Course.trashed_at: "À la corbeille depuis",
    }
    column_formatters = {
        Course.instructor_id: details_link("user", "instructor_id"),
        Course.price_cents: euros("price_cents"),
    }
    column_formatters_detail = {
        Course.instructor_id: details_link("user", "instructor_id", full=True),
        Course.price_cents: euros("price_cents"),
    }
    column_searchable_list = [Course.title, Course.slug]
    link_params = {"instructor_id": Course.instructor_id}
    column_sortable_list = [Course.title, Course.updated_at, Course.published_at, Course.rating_avg]
    column_default_sort = (Course.updated_at, True)
    column_filters = [
        enum_filter(Course.status, "Statut", COURSE_STATUS),
        ChoiceFilter("category", "Catégorie", [(c, c, Course.category == c) for c in CATEGORIES]),
        enum_filter(Course.level, "Niveau", LEVELS),
        ChoiceFilter(
            "paid",
            "Prix",
            [
                ("yes", "Payant", Course.price_cents > 0),
                ("no", "Gratuit", func.coalesce(Course.price_cents, 0) == 0),
            ],
        ),
        null_filter(Course.trashed_at, "Corbeille", "À la corbeille", "Hors corbeille"),
    ]

    def studio_url(self, model: Any) -> str | None:
        return f"/studio/courses/{model.id}/edit"

    async def details_extras(self, request: Request, model: Any) -> list[tuple[str, str, str | None]]:
        async with backoffice_sessionmaker()() as db:
            modules = await db.scalar(select(func.count()).where(Module.course_id == model.id))
            lessons = await db.scalar(select(func.count()).where(Lesson.course_id == model.id))

        def link(identity: str) -> str:
            return str(
                request.url_for("admin:list", identity=identity).include_query_params(course_id=model.id)
            )

        return [
            ("Modules", str(modules or 0), link("module")),
            ("Leçons", str(lessons or 0), link("lesson")),
            ("Inscriptions", "voir", link("enrollment")),
            ("Paiements", "voir", link("payment")),
            ("Avis", "voir", link("course-review")),
        ]


class ModuleAdmin(ReadOnlyView, model=Module):
    name = "Module"
    name_plural = "Modules"
    icon = "fa-solid fa-layer-group"
    category = "Catalogue"
    column_list = [Module.course_id, Module.position, Module.title]
    column_labels = {Module.course_id: "Cours", Module.position: "Position", Module.title: "Titre"}
    column_formatters = {Module.course_id: details_link("course", "course_id")}
    column_formatters_detail = {Module.course_id: details_link("course", "course_id", full=True)}
    column_searchable_list = [Module.title]
    link_params = {"course_id": Module.course_id}
    column_sortable_list = [Module.position, Module.title]
    column_default_sort = [(Module.course_id, False), (Module.position, False)]


class LessonAdmin(ReadOnlyView, model=Lesson):
    name = "Leçon"
    name_plural = "Leçons"
    icon = "fa-solid fa-file-lines"
    category = "Catalogue"
    column_list = [
        Lesson.course_id,
        Lesson.module_id,
        Lesson.position,
        Lesson.title,
        Lesson.type,
        Lesson.access,
        Lesson.duration_min,
        Lesson.video_id,
        Lesson.content,
    ]
    column_labels = {
        Lesson.course_id: "Cours",
        Lesson.module_id: "Module",
        Lesson.position: "Position",
        Lesson.title: "Titre",
        Lesson.type: "Type",
        Lesson.access: "Accès",
        Lesson.duration_min: "Durée (min)",
        Lesson.video_id: "Vidéo",
        Lesson.content: "Contenu",
    }
    column_formatters = {
        Lesson.course_id: details_link("course", "course_id"),
        Lesson.module_id: details_link("module", "module_id"),
        Lesson.video_id: details_link("video", "video_id"),
        Lesson.content: json_summary("content"),
    }
    column_formatters_detail = {
        Lesson.course_id: details_link("course", "course_id", full=True),
        Lesson.module_id: details_link("module", "module_id", full=True),
        Lesson.video_id: details_link("video", "video_id", full=True),
        Lesson.content: json_full("content"),
    }
    column_searchable_list = [Lesson.title]
    link_params = {"course_id": Lesson.course_id, "module_id": Lesson.module_id}
    column_sortable_list = [Lesson.position, Lesson.title, Lesson.duration_min]
    column_default_sort = [(Lesson.course_id, False), (Lesson.position, False)]
    column_filters = [
        enum_filter(Lesson.type, "Type", LESSON_TYPES),
        enum_filter(Lesson.access, "Accès", ACCESS),
        null_filter(Lesson.video_id, "Vidéo", "Avec vidéo", "Sans vidéo"),
    ]

    def studio_url(self, model: Any) -> str | None:
        return f"/studio/lessons/{model.id}"

    async def details_extras(self, request: Request, model: Any) -> list[tuple[str, str, str | None]]:
        def link(identity: str) -> str:
            return str(
                request.url_for("admin:list", identity=identity).include_query_params(lesson_id=model.id)
            )

        return [
            ("Questions du quiz", "voir", link("quiz-question")),
            ("Ressources", "voir", link("resource")),
            ("Commentaires", "voir", link("comment")),
        ]


class QuizQuestionAdmin(ReadOnlyView, model=QuizQuestion):
    name = "Question"
    name_plural = "Questions de quiz"
    icon = "fa-solid fa-circle-question"
    category = "Catalogue"
    column_list = [QuizQuestion.lesson_id, QuizQuestion.position, QuizQuestion.prompt]
    column_labels = {
        QuizQuestion.lesson_id: "Leçon",
        QuizQuestion.position: "Position",
        QuizQuestion.prompt: "Énoncé",
        QuizQuestion.options: "Réponses",
        QuizQuestion.answer_index: "Bonne réponse (rang)",
    }
    column_formatters = {
        QuizQuestion.lesson_id: details_link("lesson", "lesson_id"),
        QuizQuestion.prompt: excerpt("prompt"),
    }
    column_formatters_detail = {
        QuizQuestion.lesson_id: details_link("lesson", "lesson_id", full=True),
        QuizQuestion.options: json_full("options"),
    }
    column_searchable_list = [QuizQuestion.prompt]
    link_params = {"lesson_id": QuizQuestion.lesson_id}
    column_default_sort = [(QuizQuestion.lesson_id, False), (QuizQuestion.position, False)]


class ResourceAdmin(ReadOnlyView, model=Resource):
    name = "Ressource"
    name_plural = "Ressources"
    icon = "fa-solid fa-paperclip"
    category = "Catalogue"
    column_list = [
        Resource.lesson_id,
        Resource.name,
        Resource.kind,
        Resource.storage_key,
        Resource.url,
        Resource.size_bytes,
    ]
    column_labels = {
        Resource.lesson_id: "Leçon",
        Resource.name: "Nom",
        Resource.kind: "Type",
        Resource.storage_key: "Fichier (clé)",
        Resource.url: "Lien",
        Resource.size_bytes: "Taille (octets)",
    }
    column_formatters = {Resource.lesson_id: details_link("lesson", "lesson_id")}
    column_formatters_detail = {Resource.lesson_id: details_link("lesson", "lesson_id", full=True)}
    column_searchable_list = [Resource.name]
    link_params = {"lesson_id": Resource.lesson_id}
    column_filters = [enum_filter(Resource.kind, "Type", {k: k.value for k in ResourceKind})]


class VideoAdmin(ReadOnlyView, model=Video):
    name = "Vidéo"
    name_plural = "Vidéos"
    icon = "fa-solid fa-film"
    category = "Catalogue"
    column_list = [
        Video.owner_id,
        Video.tier,
        Video.status,
        Video.youtube_id,
        Video.publish_to_youtube,
        Video.duration_s,
        Video.created_at,
    ]
    column_labels = {
        Video.owner_id: "Propriétaire",
        Video.tier: "Niveau",
        Video.status: "Statut",
        Video.youtube_id: "YouTube",
        Video.publish_to_youtube: "À publier sur YouTube",
        Video.duration_s: "Durée (s)",
        Video.created_at: "Créée",
        Video.storage_key: "Fichier (clé)",
    }
    column_formatters = {Video.owner_id: details_link("user", "owner_id")}
    column_formatters_detail = {Video.owner_id: details_link("user", "owner_id", full=True)}
    column_searchable_list = [Video.youtube_id]
    link_params = {"owner_id": Video.owner_id}
    column_sortable_list = [Video.created_at]
    column_default_sort = (Video.created_at, True)
    column_filters = [
        enum_filter(Video.tier, "Niveau", {t: t.value for t in VideoTier}),
        enum_filter(Video.status, "Statut", {s: s.value for s in VideoStatus}),
        bool_filter(Video.publish_to_youtube, "À publier sur YouTube"),
    ]


class MediaUploadAdmin(ReadOnlyView, model=MediaUpload):
    name = "Dépôt"
    name_plural = "Dépôts de fichiers"
    icon = "fa-solid fa-upload"
    category = "Catalogue"
    column_list = [
        MediaUpload.owner_id,
        MediaUpload.purpose,
        MediaUpload.content_type,
        MediaUpload.size_bytes,
        MediaUpload.status,
        MediaUpload.file_name,
        MediaUpload.created_at,
    ]
    column_labels = {
        MediaUpload.owner_id: "Propriétaire",
        MediaUpload.purpose: "Usage",
        MediaUpload.content_type: "Type",
        MediaUpload.size_bytes: "Taille (octets)",
        MediaUpload.status: "Statut",
        MediaUpload.file_name: "Nom d'origine",
        MediaUpload.created_at: "Créé",
        MediaUpload.storage_key: "Fichier (clé)",
        MediaUpload.multipart_upload_id: "Envoi en plusieurs parties",
    }
    column_formatters = {MediaUpload.owner_id: details_link("user", "owner_id")}
    column_formatters_detail = {MediaUpload.owner_id: details_link("user", "owner_id", full=True)}
    column_searchable_list = [MediaUpload.file_name]
    link_params = {"owner_id": MediaUpload.owner_id}
    column_sortable_list = [MediaUpload.created_at, MediaUpload.size_bytes]
    column_default_sort = (MediaUpload.created_at, True)
    column_filters = [
        ChoiceFilter(
            "purpose",
            "Usage",
            [(p, p, MediaUpload.purpose == p) for p in ("avatar", "cover", "image", "resource", "video")],
        ),
        enum_filter(MediaUpload.status, "Statut", {s: s.value for s in UploadStatus}),
        null_filter(MediaUpload.multipart_upload_id, "Plusieurs parties", "Oui", "Non"),
    ]
