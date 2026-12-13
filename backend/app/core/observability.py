"""Supervision (docs/operations/MONITORING.md).

- Journaux : JSON d'une ligne en recette et en production (texte en développement), avec
  l'identifiant de requête (`X-Request-ID`) et, si les traces sont actives, l'identifiant de trace.
- Journal d'accès : une ligne par requête avec le chemin *modèle* de la route (`/courses/{id_or_slug}`),
  jamais l'URL réelle ni la chaîne de requête, pour ne pas journaliser de jetons ou d'adresses.
- Erreurs : Sentry si `LH_SENTRY_DSN` est défini, sans données personnelles ni corps de requête.
- Traces : OpenTelemetry si `OTEL_EXPORTER_OTLP_ENDPOINT` (ou `…_TRACES_ENDPOINT`) est défini ;
  variables standard d'OpenTelemetry pour le reste (en-têtes d'authentification, échantillonnage).
"""

from __future__ import annotations

import json
import logging
import os
import re
import time
import uuid
from contextvars import ContextVar
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from starlette.datastructures import MutableHeaders

if TYPE_CHECKING:
    from fastapi import FastAPI
    from sqlalchemy.ext.asyncio import AsyncEngine
    from starlette.types import ASGIApp, Message, Receive, Scope, Send

    from app.core.config import Settings

REQUEST_ID_HEADER = "X-Request-ID"
# Identifiant transmis par le proxy (Caddy, Nginx) : repris seulement s'il est sage.
_VALID_REQUEST_ID = re.compile(r"[A-Za-z0-9._-]{8,64}")
request_id_var: ContextVar[str | None] = ContextVar("request_id", default=None)

access_log = logging.getLogger("learnhub.access")
_tracing_enabled = False

# Attributs propres au journal d'accès, recopiés dans la ligne JSON.
_ACCESS_FIELDS = ("method", "path", "status", "duration_ms")


def _trace_id() -> str | None:
    if not _tracing_enabled:
        return None
    from opentelemetry import trace

    context = trace.get_current_span().get_span_context()
    return format(context.trace_id, "032x") if context.is_valid else None


class JsonFormatter(logging.Formatter):
    """Une ligne JSON par événement, lisible par journald, Docker et les collecteurs."""

    def __init__(self, component: str) -> None:
        super().__init__()
        self.component = component

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "time": datetime.fromtimestamp(record.created, UTC).isoformat(timespec="milliseconds"),
            "level": record.levelname,
            "component": self.component,
            "logger": record.name,
            "message": record.getMessage(),
        }
        request_id = request_id_var.get()
        if request_id:
            payload["request_id"] = request_id
        trace_id = _trace_id()
        if trace_id:
            payload["trace_id"] = trace_id
        for field in _ACCESS_FIELDS:
            if hasattr(record, field):
                payload[field] = getattr(record, field)
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False, default=str)


class _RequestIdFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = request_id_var.get() or "-"
        return True


def configure_logging(settings: Settings, component: str) -> None:
    """Installe notre format sur la racine et sur uvicorn ; idempotent (appelé à chaque `create_app`)."""
    handler = logging.StreamHandler()
    if settings.log_json:
        handler.setFormatter(JsonFormatter(component))
    else:
        handler.addFilter(_RequestIdFilter())
        handler.setFormatter(
            logging.Formatter("%(asctime)s %(levelname)s %(name)s [%(request_id)s] %(message)s")
        )
    handler._learnhub = True  # type: ignore[attr-defined]
    root = logging.getLogger()
    # Seuls nos propres gestionnaires sont remplacés (pas ceux de pytest ou d'un hôte).
    root.handlers = [h for h in root.handlers if not getattr(h, "_learnhub", False)] + [handler]
    root.setLevel(settings.log_level.upper())
    # Les journaux d'uvicorn passent par le même format ; son journal d'accès est remplacé par le
    # nôtre (chemins modèles, durée, identifiant de requête).
    for name in ("uvicorn", "uvicorn.error"):
        logging.getLogger(name).handlers = []
        logging.getLogger(name).propagate = True
    logging.getLogger("uvicorn.access").disabled = True


def route_template(scope: Scope) -> str:
    """Chemin modèle complet (`/api/v1/courses/{id_or_slug}`), sans les valeurs réelles.

    Les routeurs inclus ne connaissent que leur chemin relatif : le préfixe est déduit du chemin
    réel, privé de la partie correspondant à la route une fois ses paramètres remplacés.
    """
    route = scope.get("route")
    template = getattr(route, "path_format", None) or getattr(route, "path", None)
    if not template:
        return "(hors route)"
    path: str = scope["path"]
    try:
        rendered = template.format(**{key: str(value) for key, value in scope.get("path_params", {}).items()})
    except (KeyError, IndexError, ValueError):
        return str(template)
    return path[: -len(rendered)] + template if path.endswith(rendered) else str(template)


class RequestContextMiddleware:
    """Identifiant de requête et journal d'accès, en middleware ASGI pur (sans tâche ni copie)."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        incoming = dict(scope["headers"]).get(REQUEST_ID_HEADER.lower().encode(), b"").decode("latin-1")
        request_id = incoming if _VALID_REQUEST_ID.fullmatch(incoming) else uuid.uuid4().hex
        token = request_id_var.set(request_id)
        started = time.perf_counter()
        status = 500

        async def send_with_id(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                MutableHeaders(scope=message).append(REQUEST_ID_HEADER, request_id)
            await send(message)

        try:
            await self.app(scope, receive, send_with_id)
        finally:
            path = route_template(scope)
            # Fichiers du back-office et sondes de santé : au niveau DEBUG, pour ne pas noyer le reste.
            quiet = path.endswith("/health") or "/statics/" in scope["path"]
            access_log.log(
                logging.DEBUG if quiet and status < 400 else logging.INFO,
                "%s %s %s",
                scope["method"],
                path,
                status,
                extra={
                    "method": scope["method"],
                    "path": path,
                    "status": status,
                    "duration_ms": round((time.perf_counter() - started) * 1000, 1),
                },
            )
            request_id_var.reset(token)


def _scrub_event(event: Any, _hint: Any) -> Any:
    """Dernier filet avant l'envoi à Sentry : ni cookies, ni en-têtes d'authentification, ni corps."""
    request = event.get("request")
    if isinstance(request, dict):
        request.pop("cookies", None)
        request.pop("data", None)
        request.pop("query_string", None)
        headers = request.get("headers")
        if isinstance(headers, dict):
            for name in list(headers):
                if name.lower() in ("cookie", "authorization", "x-csrf-token", "x-forwarded-for"):
                    headers.pop(name)
    request_id = request_id_var.get()
    if request_id:
        event.setdefault("tags", {})["request_id"] = request_id
    return event


def init_sentry(settings: Settings, component: str) -> bool:
    if not settings.sentry_dsn:
        return False
    import sentry_sdk

    sentry_sdk.init(
        dsn=settings.sentry_dsn.get_secret_value(),
        environment=settings.environment,
        release=settings.release,
        send_default_pii=False,
        max_request_body_size="never",
        traces_sample_rate=settings.sentry_traces_sample_rate,
        before_send=_scrub_event,
    )
    sentry_sdk.set_tag("component", component)
    return True


def tracing_configured() -> bool:
    return bool(
        os.environ.get("OTEL_EXPORTER_OTLP_ENDPOINT") or os.environ.get("OTEL_EXPORTER_OTLP_TRACES_ENDPOINT")
    )


def init_tracing(settings: Settings, component: str, app: FastAPI | None = None) -> bool:
    """Traces OTLP (HTTP) : requêtes FastAPI, appels httpx sortants ; la base, voir `trace_engine`."""
    global _tracing_enabled
    if not tracing_configured() or _tracing_enabled:
        return _tracing_enabled
    from opentelemetry import trace
    from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
    from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor
    from opentelemetry.sdk.resources import Resource
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import BatchSpanProcessor

    resource = Resource.create(
        {
            "service.name": os.environ.get("OTEL_SERVICE_NAME", f"learnhub-{component}"),
            "service.version": settings.release or "dev",
            "deployment.environment": settings.environment,
        }
    )
    provider = TracerProvider(resource=resource)
    provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))
    trace.set_tracer_provider(provider)
    HTTPXClientInstrumentor().instrument()  # type: ignore[no-untyped-call]
    if app is not None:
        from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor

        FastAPIInstrumentor.instrument_app(app, excluded_urls="api/v1/health")
    _tracing_enabled = True
    return True


def trace_engine(engine: AsyncEngine) -> None:
    """Requêtes SQL dans les traces (texte paramétré, sans les valeurs)."""
    if not _tracing_enabled:
        return
    from opentelemetry.instrumentation.sqlalchemy import SQLAlchemyInstrumentor

    SQLAlchemyInstrumentor().instrument(  # type: ignore[no-untyped-call]
        engine=engine.sync_engine, enable_commenter=False
    )
