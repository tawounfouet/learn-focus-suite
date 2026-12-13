"""Comptes : utilisateurs, sessions, jetons d'e-mail (docs/BACKOFFICE.md, 8.1)."""

from typing import Any
from urllib.parse import quote

from sqlalchemy import func, select
from starlette.requests import Request

from app.backoffice import backoffice_sessionmaker
from app.backoffice.views.base import (
    ReadOnlyView,
    bool_filter,
    details_link,
    enum_filter,
    json_full,
    masked_ip,
    null_filter,
    truncated,
)
from app.modules.community.models import CourseReview
from app.modules.identity.models import EmailToken, EmailTokenPurpose, User, UserRole, UserSession, UserStatus
from app.modules.identity.service import utcnow
from app.modules.learning.models import Enrollment
from app.modules.payments.models import Payment

ROLE_LABELS = {
    UserRole.LEARNER: "Apprenant",
    UserRole.INSTRUCTOR: "Formateur",
    UserRole.ADMIN: "Administrateur",
}
STATUS_LABELS = {status: status.value for status in UserStatus}


class UserAdmin(ReadOnlyView, model=User):
    name = "Utilisateur"
    name_plural = "Utilisateurs"
    icon = "fa-solid fa-user"
    category = "Comptes"
    secret_columns = ("password_hash",)
    column_list = [
        User.email,
        User.first_name,
        User.last_name,
        User.role,
        User.status,
        User.email_verified_at,
        User.joined_at,
        User.last_active_at,
        User.anonymized_at,
    ]
    column_labels = {
        User.email: "E-mail",
        User.first_name: "Prénom",
        User.last_name: "Nom",
        User.role: "Rôle",
        User.status: "Statut",
        User.email_verified_at: "Vérifié le",
        User.joined_at: "Inscrit le",
        User.last_active_at: "Dernière activité",
        User.anonymized_at: "Anonymisé le",
        User.bio: "Présentation",
        User.location: "Localisation",
        User.timezone: "Fuseau horaire",
        User.interests: "Centres d'intérêt",
        User.avatar_key: "Photo (clé)",
        User.preferences: "Préférences",
        User.failed_logins: "Échecs de connexion",
        User.locked_until: "Verrouillé jusqu'au",
    }
    column_searchable_list = [User.email, User.last_name]
    column_sortable_list = [User.email, User.joined_at, User.last_active_at]
    column_default_sort = (User.joined_at, True)
    column_filters = [
        enum_filter(User.role, "Rôle", ROLE_LABELS),
        enum_filter(User.status, "Statut", STATUS_LABELS),
        null_filter(User.email_verified_at, "E-mail vérifié", "Vérifié", "Non vérifié"),
        null_filter(User.anonymized_at, "Anonymisé", "Anonymisé", "Non anonymisé"),
    ]
    column_formatters_detail = {User.preferences: json_full("preferences")}

    def studio_url(self, model: Any) -> str | None:
        return f"/studio/users?q={quote(model.email)}"

    async def details_extras(self, request: Request, model: Any) -> list[tuple[str, str, str | None]]:
        now = utcnow()
        async with backoffice_sessionmaker()() as db:
            enrollments = await db.scalar(select(func.count()).where(Enrollment.user_id == model.id))
            payments = await db.scalar(select(func.count()).where(Payment.user_id == model.id))
            sessions = await db.scalar(
                select(func.count()).where(
                    UserSession.user_id == model.id,
                    UserSession.revoked_at.is_(None),
                    UserSession.expires_at > now,
                )
            )
            reviews = await db.scalar(select(func.count()).where(CourseReview.user_id == model.id))

        def link(identity: str) -> str:
            return str(
                request.url_for("admin:list", identity=identity).include_query_params(user_id=model.id)
            )

        return [
            ("Inscriptions", str(enrollments or 0), link("enrollment")),
            ("Paiements", str(payments or 0), link("payment")),
            ("Sessions actives", str(sessions or 0), link("user-session")),
            ("Avis", str(reviews or 0), link("course-review")),
            ("Activité quotidienne", "voir", link("activity-daily")),
            ("Notifications", "voir", link("notification")),
        ]


class SessionAdmin(ReadOnlyView, model=UserSession):
    name = "Session"
    name_plural = "Sessions"
    icon = "fa-solid fa-key"
    category = "Comptes"
    secret_columns = ("token_hash",)
    column_list = [
        UserSession.user_id,
        UserSession.created_at,
        UserSession.last_seen_at,
        UserSession.expires_at,
        UserSession.revoked_at,
        UserSession.remember,
        UserSession.ip,
        UserSession.user_agent,
    ]
    column_labels = {
        UserSession.user_id: "Utilisateur",
        UserSession.created_at: "Créée",
        UserSession.last_seen_at: "Vue le",
        UserSession.expires_at: "Expire",
        UserSession.revoked_at: "Révoquée",
        UserSession.remember: "Se souvenir",
        UserSession.ip: "IP (masquée)",
        UserSession.user_agent: "Navigateur",
    }
    column_formatters = {
        UserSession.user_id: details_link("user", "user_id"),
        UserSession.ip: masked_ip("ip"),
        UserSession.user_agent: truncated("user_agent", 80),
    }
    column_formatters_detail = {
        UserSession.user_id: details_link("user", "user_id", full=True),
        UserSession.ip: masked_ip("ip"),
        UserSession.user_agent: truncated("user_agent", 80),
    }
    column_searchable_list = [UserSession.user_agent]
    email_join = "user_id"
    link_params = {"user_id": UserSession.user_id}
    column_sortable_list = [UserSession.created_at, UserSession.last_seen_at]
    column_default_sort = (UserSession.last_seen_at, True)
    column_filters = [
        null_filter(UserSession.revoked_at, "Révoquée", "Révoquée", "Non révoquée"),
        bool_filter(UserSession.remember, "Se souvenir"),
    ]


PURPOSE_LABELS = {purpose: purpose.value for purpose in EmailTokenPurpose}


class EmailTokenAdmin(ReadOnlyView, model=EmailToken):
    name = "Jeton d'e-mail"
    name_plural = "Jetons d'e-mail"
    icon = "fa-solid fa-envelope-open"
    category = "Comptes"
    secret_columns = ("token_hash",)
    column_list = [
        EmailToken.user_id,
        EmailToken.purpose,
        EmailToken.created_at,
        EmailToken.expires_at,
        EmailToken.used_at,
    ]
    column_labels = {
        EmailToken.user_id: "Utilisateur",
        EmailToken.purpose: "Usage",
        EmailToken.created_at: "Créé",
        EmailToken.expires_at: "Expire",
        EmailToken.used_at: "Utilisé le",
    }
    column_formatters = {EmailToken.user_id: details_link("user", "user_id")}
    column_formatters_detail = {EmailToken.user_id: details_link("user", "user_id", full=True)}
    column_searchable_list = [EmailToken.purpose]
    email_join = "user_id"
    link_params = {"user_id": EmailToken.user_id}
    column_sortable_list = [EmailToken.created_at]
    column_default_sort = (EmailToken.created_at, True)
    column_filters = [
        enum_filter(EmailToken.purpose, "Usage", PURPOSE_LABELS),
        null_filter(EmailToken.used_at, "Utilisé", "Utilisé", "Non utilisé"),
    ]
