"""Point d'entrée de l'API LearnHub : `uvicorn app.main:app`."""

import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from sqlalchemy import text

from app.core.config import get_settings
from app.core.db import DbSession, dispose_engine, get_engine
from app.core.errors import install_error_handlers, problem
from app.modules.admin.router import router as admin_router
from app.modules.catalog.router import router as catalog_router
from app.modules.community.router import router as community_router
from app.modules.identity.router import router as identity_router
from app.modules.instructor.router import router as instructor_router
from app.modules.learning.router import router as learning_router
from app.modules.media.router import router as media_router
from app.modules.notifications.router import router as notifications_router
from app.modules.payments.router import router as payments_router
from app.modules.studio.router import router as studio_router

API_PREFIX = "/api/v1"
UNSAFE_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    get_engine()
    yield
    await dispose_engine()


def create_app() -> FastAPI:
    settings = get_settings()
    logging.basicConfig(level=logging.INFO)
    app = FastAPI(
        title="LearnHub API",
        version="1.0.0",
        lifespan=lifespan,
        # Contrat et documentation interactive : développement et tests seulement ;
        # le contrat versionné reste dans src/api/openapi.json (app.scripts.export_openapi).
        openapi_url=f"{API_PREFIX}/openapi.json" if not settings.is_production_like else None,
        docs_url=f"{API_PREFIX}/docs" if not settings.is_production_like else None,
        redoc_url=None,
    )
    install_error_handlers(app)

    allowed_origins = set(settings.allowed_origins)

    @app.middleware("http")
    async def check_origin(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
        """Défense CSRF complémentaire : une requête qui modifie et vient d'une autre origine est refusée.
        Les webhooks (appels serveur à serveur, sans en-tête Origin) ne sont pas concernés."""
        origin = request.headers.get("origin")
        if request.method in UNSAFE_METHODS and origin is not None and origin not in allowed_origins:
            return problem("csrf_failed", 403, "Origine de la requête non autorisée.")
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Cache-Control", "no-store")
        return response

    @app.get(f"{API_PREFIX}/health", tags=["Supervision"])
    async def health(db: DbSession) -> dict[str, str]:
        await db.execute(text("SELECT 1"))
        return {"status": "ok"}

    app.include_router(identity_router, prefix=API_PREFIX)
    app.include_router(catalog_router, prefix=API_PREFIX)
    app.include_router(learning_router, prefix=API_PREFIX)
    app.include_router(community_router, prefix=API_PREFIX)
    app.include_router(notifications_router, prefix=API_PREFIX)
    app.include_router(instructor_router, prefix=API_PREFIX)
    app.include_router(admin_router, prefix=API_PREFIX)
    app.include_router(media_router, prefix=API_PREFIX)
    app.include_router(payments_router, prefix=API_PREFIX)
    app.include_router(studio_router, prefix=API_PREFIX)
    if settings.backoffice_active:
        from app.backoffice import mount_backoffice

        mount_backoffice(app)
    return app


app = create_app()
