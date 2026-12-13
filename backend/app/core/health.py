"""Santé du service et réglages publics de supervision (docs/operations/MONITORING.md).

- `/health` : vivacité (l'API répond et joint la base). Sondé par le déploiement et Docker.
- `/health/ready` : disponibilité complète, pour la surveillance externe. 503 si le worker ne tourne
  plus ou si des e-mails restent en souffrance. Ni compteurs ni détails : seulement l'état par
  contrôle, la page étant publique.
- `/telemetry` : DSN Sentry du front (public par nature), environnement et version.
"""

from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Response, status
from sqlalchemy import text

from app.core.config import get_settings
from app.core.db import DbSession
from app.modules.identity.schemas import CamelModel

router = APIRouter(tags=["Supervision"])

# Le worker planifie `publish_scheduled` toutes les 5 minutes : trois passages manqués = arrêté.
WORKER_LATE_AFTER = timedelta(minutes=15)
# Un e-mail prêt à partir depuis plus longtemps : envoi bloqué (worker ou fournisseur).
MAIL_LATE_AFTER = timedelta(minutes=15)

CheckState = Literal["ok", "late", "error"]


class ReadinessOut(CamelModel):
    status: Literal["ok", "degraded"]
    checks: dict[str, CheckState]


class TelemetryOut(CamelModel):
    sentry_dsn: str | None
    environment: str
    release: str | None


@router.get("/health")
async def health(db: DbSession) -> dict[str, str]:
    await db.execute(text("SELECT 1"))
    return {"status": "ok"}


@router.get(
    "/health/ready",
    response_model=ReadinessOut,
    responses={503: {"model": ReadinessOut, "description": "Un contrôle a échoué"}},
)
async def ready(db: DbSession, response: Response) -> ReadinessOut:
    checks: dict[str, CheckState] = {}
    try:
        await db.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception:
        checks["database"] = "error"
    if checks["database"] == "ok":
        # defer_timestamp : heure de planification, en secondes depuis l'époque Unix.
        late_worker = await db.scalar(
            text(
                "SELECT coalesce(max(defer_timestamp) < extract(epoch FROM now()) - :secs, true) "
                "FROM procrastinate_periodic_defers WHERE task_name = 'publish_scheduled'"
            ),
            {"secs": WORKER_LATE_AFTER.total_seconds()},
        )
        checks["worker"] = "late" if late_worker else "ok"
        stuck_mail = await db.scalar(
            text(
                "SELECT EXISTS (SELECT 1 FROM notification_outbox WHERE status = 'pending' "
                "AND next_attempt_at < now() - make_interval(secs => :secs))"
            ),
            {"secs": MAIL_LATE_AFTER.total_seconds()},
        )
        checks["mail"] = "late" if stuck_mail else "ok"
    healthy = all(state == "ok" for state in checks.values())
    if not healthy:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    response.headers["Cache-Control"] = "no-store"
    return ReadinessOut(status="ok" if healthy else "degraded", checks=checks)


@router.get("/telemetry", response_model=TelemetryOut)
async def telemetry() -> TelemetryOut:
    settings = get_settings()
    return TelemetryOut(
        sentry_dsn=settings.sentry_frontend_dsn or None,
        environment=settings.environment,
        release=settings.release,
    )
