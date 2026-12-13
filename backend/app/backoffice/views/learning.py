"""Apprentissage (8.3) et communauté (8.4)."""

from typing import Any

from sqlalchemy import Select, String, cast, false, or_, select
from starlette.requests import Request

from app.backoffice.views.base import (
    ChoiceFilter,
    ReadOnlyView,
    details_link,
    enum_filter,
    excerpt,
    null_filter,
)
from app.modules.catalog.models import Course
from app.modules.community.models import Comment, CourseReview
from app.modules.identity.models import User
from app.modules.learning.models import (
    ActivityDaily,
    Certificate,
    Enrollment,
    EnrollmentStatus,
    LessonProgress,
)


class EnrollmentAdmin(ReadOnlyView, model=Enrollment):
    name = "Inscription"
    name_plural = "Inscriptions"
    icon = "fa-solid fa-user-graduate"
    category = "Apprentissage"
    column_list = [
        Enrollment.user_id,
        Enrollment.course_id,
        Enrollment.status,
        Enrollment.enrolled_at,
        Enrollment.last_activity_at,
        Enrollment.completed_at,
        Enrollment.revoked_at,
    ]
    column_labels = {
        Enrollment.user_id: "Apprenant",
        Enrollment.course_id: "Cours",
        Enrollment.status: "Statut",
        Enrollment.enrolled_at: "Inscrit le",
        Enrollment.last_activity_at: "Dernière activité",
        Enrollment.completed_at: "Terminé le",
        Enrollment.revoked_at: "Révoqué le",
        Enrollment.last_lesson_id: "Dernière leçon",
    }
    column_formatters = {
        Enrollment.user_id: details_link("user", "user_id"),
        Enrollment.course_id: details_link("course", "course_id"),
    }
    column_formatters_detail = {
        Enrollment.user_id: details_link("user", "user_id", full=True),
        Enrollment.course_id: details_link("course", "course_id", full=True),
        Enrollment.last_lesson_id: details_link("lesson", "last_lesson_id", full=True),
    }
    column_searchable_list = [Enrollment.status]
    link_params = {"user_id": Enrollment.user_id, "course_id": Enrollment.course_id}
    column_sortable_list = [Enrollment.enrolled_at, Enrollment.last_activity_at]
    column_default_sort = (Enrollment.enrolled_at, True)
    column_filters = [
        enum_filter(
            Enrollment.status,
            "Statut",
            {EnrollmentStatus.ACTIVE: "Active", EnrollmentStatus.REVOKED: "Révoquée"},
        ),
        null_filter(Enrollment.completed_at, "Terminé", "Terminé", "En cours"),
    ]

    def search_query(self, stmt: Select[Any], term: str) -> Select[Any]:
        """Par e-mail de l'apprenant ou titre du cours."""
        pattern = f"%{term}%"
        users = select(User.id).where(User.email.ilike(pattern))
        courses = select(Course.id).where(Course.title.ilike(pattern))
        return stmt.where(or_(false(), Enrollment.user_id.in_(users), Enrollment.course_id.in_(courses)))

    async def details_extras(self, request: Request, model: Any) -> list[tuple[str, str, str | None]]:
        url = request.url_for("admin:list", identity="lesson-progress").include_query_params(
            enrollment_id=model.id
        )
        return [("Progression", "voir les leçons terminées", str(url))]


class LessonProgressAdmin(ReadOnlyView, model=LessonProgress):
    name = "Progression"
    name_plural = "Progression"
    icon = "fa-solid fa-list-check"
    category = "Apprentissage"
    filtered_only = True
    column_list = [LessonProgress.enrollment_id, LessonProgress.lesson_id, LessonProgress.completed_at]
    column_labels = {
        LessonProgress.enrollment_id: "Inscription",
        LessonProgress.lesson_id: "Leçon",
        LessonProgress.completed_at: "Terminée le",
    }
    column_formatters = {
        LessonProgress.enrollment_id: details_link("enrollment", "enrollment_id"),
        LessonProgress.lesson_id: details_link("lesson", "lesson_id"),
    }
    link_params = {"enrollment_id": LessonProgress.enrollment_id, "lesson_id": LessonProgress.lesson_id}
    column_default_sort = (LessonProgress.completed_at, True)


class ActivityDailyAdmin(ReadOnlyView, model=ActivityDaily):
    name = "Activité"
    name_plural = "Activité quotidienne"
    icon = "fa-solid fa-chart-line"
    category = "Apprentissage"
    filtered_only = True
    column_list = [ActivityDaily.user_id, ActivityDaily.day, ActivityDaily.minutes]
    column_labels = {
        ActivityDaily.user_id: "Utilisateur",
        ActivityDaily.day: "Jour",
        ActivityDaily.minutes: "Minutes",
    }
    column_formatters = {ActivityDaily.user_id: details_link("user", "user_id")}
    link_params = {"user_id": ActivityDaily.user_id}
    column_sortable_list = [ActivityDaily.day]
    column_default_sort = (ActivityDaily.day, True)


class CertificateAdmin(ReadOnlyView, model=Certificate):
    name = "Certificat"
    name_plural = "Certificats"
    icon = "fa-solid fa-award"
    category = "Apprentissage"
    column_list = [
        Certificate.number,
        Certificate.code,
        Certificate.user_id,
        Certificate.course_id,
        Certificate.issued_at,
        Certificate.revoked_at,
    ]
    column_labels = {
        Certificate.number: "Numéro",
        Certificate.code: "Code",
        Certificate.user_id: "Apprenant",
        Certificate.course_id: "Cours",
        Certificate.issued_at: "Délivré le",
        Certificate.revoked_at: "Révoqué le",
        Certificate.pdf_key: "PDF (clé)",
    }
    column_formatters = {
        Certificate.user_id: details_link("user", "user_id"),
        Certificate.course_id: details_link("course", "course_id"),
    }
    column_formatters_detail = {
        Certificate.user_id: details_link("user", "user_id", full=True),
        Certificate.course_id: details_link("course", "course_id", full=True),
    }
    column_searchable_list = [Certificate.code, Certificate.number]
    link_params = {"user_id": Certificate.user_id, "course_id": Certificate.course_id}
    column_sortable_list = [Certificate.number, Certificate.issued_at]
    column_default_sort = (Certificate.issued_at, True)
    column_filters = [null_filter(Certificate.revoked_at, "Révoqué", "Révoqué", "Valide")]

    def studio_url(self, model: Any) -> str | None:
        return f"/verify/{model.code}"

    def search_query(self, stmt: Select[Any], term: str) -> Select[Any]:
        return stmt.where(or_(Certificate.code.ilike(f"%{term}%"), cast(Certificate.number, String) == term))


class ReviewAdmin(ReadOnlyView, model=CourseReview):
    name = "Avis"
    name_plural = "Avis"
    icon = "fa-solid fa-star"
    category = "Communauté"
    column_list = [
        CourseReview.course_id,
        CourseReview.user_id,
        CourseReview.rating,
        CourseReview.body,
        CourseReview.created_at,
        CourseReview.hidden_at,
        CourseReview.hidden_reason,
    ]
    column_labels = {
        CourseReview.course_id: "Cours",
        CourseReview.user_id: "Auteur",
        CourseReview.rating: "Note",
        CourseReview.body: "Extrait",
        CourseReview.created_at: "Créé",
        CourseReview.hidden_at: "Masqué le",
        CourseReview.hidden_reason: "Motif",
        CourseReview.hidden_by: "Masqué par",
    }
    column_formatters = {
        CourseReview.course_id: details_link("course", "course_id"),
        CourseReview.user_id: details_link("user", "user_id"),
        CourseReview.body: excerpt("body"),
    }
    column_formatters_detail = {
        CourseReview.course_id: details_link("course", "course_id", full=True),
        CourseReview.user_id: details_link("user", "user_id", full=True),
        CourseReview.hidden_by: details_link("user", "hidden_by", full=True),
    }
    column_searchable_list = [CourseReview.body]
    link_params = {"course_id": CourseReview.course_id, "user_id": CourseReview.user_id}
    column_sortable_list = [CourseReview.created_at, CourseReview.rating]
    column_default_sort = (CourseReview.created_at, True)
    column_filters = [
        ChoiceFilter("rating", "Note", [(str(n), f"{n} ★", CourseReview.rating == n) for n in range(1, 6)]),
        null_filter(CourseReview.hidden_at, "Masqué", "Masqué", "Visible"),
    ]

    def studio_url(self, model: Any) -> str | None:
        return "/studio/reviews"


class CommentAdmin(ReadOnlyView, model=Comment):
    name = "Commentaire"
    name_plural = "Commentaires"
    icon = "fa-solid fa-comments"
    category = "Communauté"
    column_list = [
        Comment.lesson_id,
        Comment.author_id,
        Comment.body,
        Comment.parent_id,
        Comment.created_at,
        Comment.deleted_at,
    ]
    column_labels = {
        Comment.lesson_id: "Leçon",
        Comment.author_id: "Auteur",
        Comment.body: "Extrait",
        Comment.parent_id: "Réponse à",
        Comment.created_at: "Créé",
        Comment.deleted_at: "Supprimé le",
    }
    column_formatters = {
        Comment.lesson_id: details_link("lesson", "lesson_id"),
        Comment.author_id: details_link("user", "author_id"),
        Comment.parent_id: details_link("comment", "parent_id"),
        Comment.body: excerpt("body"),
    }
    column_formatters_detail = {
        Comment.lesson_id: details_link("lesson", "lesson_id", full=True),
        Comment.author_id: details_link("user", "author_id", full=True),
        Comment.parent_id: details_link("comment", "parent_id", full=True),
    }
    column_searchable_list = [Comment.body]
    link_params = {"lesson_id": Comment.lesson_id, "author_id": Comment.author_id}
    column_sortable_list = [Comment.created_at]
    column_default_sort = (Comment.created_at, True)
    column_filters = [null_filter(Comment.deleted_at, "Supprimé", "Supprimé", "Visible")]
