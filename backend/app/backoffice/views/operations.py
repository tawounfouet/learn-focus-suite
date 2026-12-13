"""Notifications et e-mails (8.6), exploitation (8.7) : journal d'audit, fichiers à effacer,
limites de débit et tâches de fond (pages libres, sans modèle ou à clé sensible)."""

from datetime import timedelta
from typing import Any

from sqladmin import BaseView, expose
from sqladmin.filters import AllUniqueStringValuesFilter
from sqlalchemy import func, select, text
from starlette.requests import Request
from starlette.responses import Response

from app.backoffice import backoffice_sessionmaker
from app.backoffice.views.base import (
    ChoiceFilter,
    ReadOnlyView,
    details_link,
    enum_filter,
    json_full,
    json_summary,
    null_filter,
)
from app.core.rate_limit_models import RateLimitBucket
from app.modules.admin.models import AuditLog
from app.modules.identity.service import utcnow
from app.modules.media.models import StorageGarbage
from app.modules.notifications.models import EmailOutbox, LearningReminder, Notification, NotificationKind


class NotificationAdmin(ReadOnlyView, model=Notification):
    name = "Notification"
    name_plural = "Notifications"
    icon = "fa-solid fa-bell"
    category = "Notifications"
    column_list = [
        Notification.user_id,
        Notification.kind,
        Notification.title,
        Notification.created_at,
        Notification.read_at,
    ]
    column_labels = {
        Notification.user_id: "Destinataire",
        Notification.kind: "Type",
        Notification.title: "Titre",
        Notification.created_at: "Créée",
        Notification.read_at: "Lue le",
        Notification.message: "Message",
        Notification.link: "Lien",
    }
    column_formatters = {Notification.user_id: details_link("user", "user_id")}
    column_formatters_detail = {Notification.user_id: details_link("user", "user_id", full=True)}
    column_searchable_list = [Notification.title]
    link_params = {"user_id": Notification.user_id}
    column_sortable_list = [Notification.created_at]
    column_default_sort = (Notification.created_at, True)
    column_filters = [
        enum_filter(Notification.kind, "Type", {k: k.value for k in NotificationKind}),
        null_filter(Notification.read_at, "Lue", "Lue", "Non lue"),
    ]


class ReminderAdmin(ReadOnlyView, model=LearningReminder):
    name = "Rappel"
    name_plural = "Rappels d'apprentissage"
    icon = "fa-solid fa-clock"
    category = "Notifications"
    column_list = [
        LearningReminder.user_id,
        LearningReminder.local_day,
        LearningReminder.kind,
        LearningReminder.sent_at,
    ]
    column_labels = {
        LearningReminder.user_id: "Utilisateur",
        LearningReminder.local_day: "Jour local",
        LearningReminder.kind: "Type",
        LearningReminder.sent_at: "Envoyé",
    }
    column_formatters = {LearningReminder.user_id: details_link("user", "user_id")}
    link_params = {"user_id": LearningReminder.user_id}
    column_sortable_list = [LearningReminder.sent_at]
    column_default_sort = (LearningReminder.sent_at, True)
    column_filters = [
        ChoiceFilter(
            "kind",
            "Type",
            [
                ("streak", "Série", LearningReminder.kind == "streak"),
                ("inactive", "Inactivité", LearningReminder.kind == "inactive"),
            ],
        )
    ]


class OutboxAdmin(ReadOnlyView, model=EmailOutbox):
    """État de la file d'e-mails : destinataire et contenu sont chiffrés et ne s'affichent jamais."""

    name = "E-mail en file"
    name_plural = "File d'e-mails"
    icon = "fa-solid fa-envelope"
    category = "Notifications"
    secret_columns = ("encrypted_payload", "recipient_hash")
    column_list = [
        EmailOutbox.event_type,
        EmailOutbox.status,
        EmailOutbox.attempts,
        EmailOutbox.next_attempt_at,
        EmailOutbox.lease_until,
        EmailOutbox.expires_at,
        EmailOutbox.last_error_code,
        EmailOutbox.sent_at,
    ]
    column_labels = {
        EmailOutbox.event_type: "Événement",
        EmailOutbox.status: "Statut",
        EmailOutbox.attempts: "Tentatives",
        EmailOutbox.next_attempt_at: "Prochain essai",
        EmailOutbox.lease_until: "Bail",
        EmailOutbox.expires_at: "Expire",
        EmailOutbox.last_error_code: "Dernière erreur",
        EmailOutbox.sent_at: "Envoyé",
        EmailOutbox.idempotency_key: "Clé d'idempotence",
    }
    column_searchable_list = [EmailOutbox.event_type, EmailOutbox.idempotency_key]
    column_sortable_list = [EmailOutbox.created_at, EmailOutbox.next_attempt_at, EmailOutbox.attempts]
    column_default_sort = (EmailOutbox.created_at, True)
    column_filters = [
        AllUniqueStringValuesFilter(EmailOutbox.status, title="Statut"),
        AllUniqueStringValuesFilter(EmailOutbox.event_type, title="Événement"),
        null_filter(EmailOutbox.last_error_code, "En erreur", "En erreur", "Sans erreur"),
    ]


class AuditLogAdmin(ReadOnlyView, model=AuditLog):
    name = "Entrée du journal"
    name_plural = "Journal d'audit"
    icon = "fa-solid fa-scroll"
    category = "Exploitation"
    column_list = [
        AuditLog.created_at,
        AuditLog.actor_id,
        AuditLog.action,
        AuditLog.target_type,
        AuditLog.target_id,
        AuditLog.details,
    ]
    column_labels = {
        AuditLog.created_at: "Date",
        AuditLog.actor_id: "Auteur",
        AuditLog.action: "Action",
        AuditLog.target_type: "Type de cible",
        AuditLog.target_id: "Cible",
        AuditLog.details: "Détails",
    }
    column_formatters = {
        AuditLog.actor_id: details_link("user", "actor_id"),
        AuditLog.details: json_summary("details"),
    }
    column_formatters_detail = {
        AuditLog.actor_id: details_link("user", "actor_id", full=True),
        AuditLog.details: json_full("details"),
    }
    column_searchable_list = [AuditLog.action]
    link_params = {"actor_id": AuditLog.actor_id, "target_id": AuditLog.target_id}
    column_sortable_list = [AuditLog.created_at]
    column_default_sort = (AuditLog.created_at, True)
    column_filters = [
        AllUniqueStringValuesFilter(AuditLog.action, title="Action"),
        AllUniqueStringValuesFilter(AuditLog.target_type, title="Type de cible"),
        ChoiceFilter(
            "period",
            "Période",
            [
                ("1d", "24 dernières heures", AuditLog.created_at >= func.now() - timedelta(days=1)),
                ("7d", "7 derniers jours", AuditLog.created_at >= func.now() - timedelta(days=7)),
                ("30d", "30 derniers jours", AuditLog.created_at >= func.now() - timedelta(days=30)),
            ],
        ),
    ]

    def studio_url(self, model: Any) -> str | None:
        return "/studio/audit"


class StorageGarbageAdmin(ReadOnlyView, model=StorageGarbage):
    name = "Fichier à effacer"
    name_plural = "Fichiers à effacer"
    icon = "fa-solid fa-trash-can"
    category = "Exploitation"
    column_list = [StorageGarbage.key, StorageGarbage.discarded_at]
    column_labels = {StorageGarbage.key: "Clé", StorageGarbage.discarded_at: "Noté le"}
    column_searchable_list = [StorageGarbage.key]
    column_sortable_list = [StorageGarbage.discarded_at]
    column_default_sort = (StorageGarbage.discarded_at, True)
    column_filters = [
        ChoiceFilter(
            "older",
            "Âge",
            [("24h", "Plus de 24 h", StorageGarbage.discarded_at < func.now() - timedelta(hours=24))],
        )
    ]


# ---------- Pages libres ----------

JOB_STATUSES = ("todo", "doing", "succeeded", "failed", "cancelled", "aborting", "aborted")


class JobsPage(BaseView):
    """Tâches de fond (procrastinate) : 200 dernières, en lecture seule."""

    name = "Tâches de fond"
    identity = "jobs"
    icon = "fa-solid fa-gears"
    category = "Exploitation"

    @expose("/jobs", methods=["GET"], identity="jobs")
    async def jobs(self, request: Request) -> Response:
        status = request.query_params.get("status")
        task = request.query_params.get("task")
        where = ["TRUE"]
        params: dict[str, Any] = {}
        if status in JOB_STATUSES:
            where.append("j.status = CAST(:status AS procrastinate_job_status)")
            params["status"] = status
        if task:
            where.append("j.task_name = :task")
            params["task"] = task
        sql = f"""
            SELECT j.id, j.queue_name, j.task_name, j.status::text AS status, j.attempts, j.scheduled_at,
                   (SELECT e.type::text || ' · ' || to_char(e.at, 'DD/MM/YYYY HH24:MI:SS')
                      FROM procrastinate_events e WHERE e.job_id = j.id
                     ORDER BY e.at DESC LIMIT 1) AS last_event
              FROM procrastinate_jobs j
             WHERE {" AND ".join(where)}
             ORDER BY j.id DESC
             LIMIT 200
        """  # noqa: S608 - conditions fixes, valeurs passées en paramètres
        async with backoffice_sessionmaker()() as db:
            rows = (await db.execute(text(sql), params)).mappings().all()
            counts = (
                await db.execute(
                    text("SELECT status::text, count(*) FROM procrastinate_jobs GROUP BY status")
                )
            ).all()
            tasks = (
                (await db.execute(text("SELECT DISTINCT task_name FROM procrastinate_jobs ORDER BY 1")))
                .scalars()
                .all()
            )
        return await self.templates.TemplateResponse(
            request,
            "backoffice/jobs.html",
            {
                "title": "Tâches de fond",
                "rows": rows,
                "counts": dict(counts),
                "statuses": JOB_STATUSES,
                "tasks": tasks,
                "status": status,
                "task": task,
            },
        )


class RateLimitsPage(BaseView):
    """Compteurs des limites de débit : clé hachée tronquée à 8 caractères, jamais en entier."""

    name = "Limites de débit"
    identity = "rate_limits"
    icon = "fa-solid fa-gauge-high"
    category = "Exploitation"

    @expose("/rate-limits", methods=["GET"], identity="rate_limits")
    async def rate_limits(self, request: Request) -> Response:
        expired = request.query_params.get("expired")
        now = utcnow()
        stmt = select(
            func.left(RateLimitBucket.key_hash, 8).label("key"),
            RateLimitBucket.hits,
            RateLimitBucket.expires_at,
            RateLimitBucket.updated_at,
        ).order_by(RateLimitBucket.updated_at.desc())
        if expired == "yes":
            stmt = stmt.where(RateLimitBucket.expires_at <= now)
        elif expired == "no":
            stmt = stmt.where(RateLimitBucket.expires_at > now)
        async with backoffice_sessionmaker()() as db:
            rows = (await db.execute(stmt.limit(200))).mappings().all()
        return await self.templates.TemplateResponse(
            request,
            "backoffice/rate_limits.html",
            {"title": "Limites de débit", "rows": rows, "expired": expired},
        )
