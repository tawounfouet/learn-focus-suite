"""Erreurs de l'API au format RFC 9457 (`application/problem+json`), avec un `code` stable."""

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

ERROR_TYPE_BASE = "https://learnhub.example/errors/"

TITLES: dict[str, str] = {
    "method_not_allowed": "Méthode non autorisée",
    "unauthenticated": "Authentification requise",
    "invalid_credentials": "Identifiants incorrects",
    "account_suspended": "Compte suspendu",
    "csrf_failed": "Requête refusée",
    "email_not_verified": "Adresse e-mail non vérifiée",
    "forbidden": "Accès refusé",
    "not_found": "Ressource introuvable",
    "payment_required": "Paiement requis",
    "withdrawal_waiver_required": "Renonciation requise",
    "payments_unavailable": "Paiement indisponible",
    "payment_provider_error": "Erreur du prestataire de paiement",
    "invalid_signature": "Signature invalide",
    "conflict": "Conflit",
    "last_admin": "Dernier administrateur",
    "validation_error": "Données invalides",
    "rate_limited": "Trop de requêtes",
    "captcha_unavailable": "Contrôle anti-robot indisponible",
    "internal_error": "Erreur interne",
}


class ApiError(Exception):
    """Erreur métier renvoyée telle quelle au client."""

    def __init__(
        self,
        code: str,
        status: int,
        detail: str | None = None,
        *,
        errors: list[dict[str, str]] | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(detail or code)
        self.code = code
        self.status = status
        self.detail = detail
        self.errors = errors
        self.headers = headers


def problem(
    code: str,
    status: int,
    detail: str | None = None,
    errors: list[dict[str, str]] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    body: dict[str, Any] = {
        "type": ERROR_TYPE_BASE + code,
        "title": TITLES.get(code, code),
        "status": status,
        "code": code,
    }
    if detail:
        body["detail"] = detail
    if errors:
        body["errors"] = errors
    return JSONResponse(body, status_code=status, media_type="application/problem+json", headers=headers)


def not_found(what: str = "Ressource") -> ApiError:
    return ApiError("not_found", 404, f"{what} introuvable.")


def validation_error(detail: str, field: str | None = None) -> ApiError:
    errors = [{"field": field, "message": detail}] if field else None
    return ApiError("validation_error", 422, detail, errors=errors)


def _field_path(loc: tuple[int | str, ...]) -> str:
    parts = [str(p) for p in loc if p not in ("body", "query", "path")]
    return ".".join(parts) or "body"


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(_: Request, exc: ApiError) -> JSONResponse:
        return problem(exc.code, exc.status, exc.detail, exc.errors, exc.headers)

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [{"field": _field_path(tuple(e["loc"])), "message": str(e["msg"])} for e in exc.errors()]
        return problem("validation_error", 422, "Certaines données sont invalides.", errors)

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = {401: "unauthenticated", 403: "forbidden", 404: "not_found", 405: "not_found"}.get(
            exc.status_code, "internal_error"
        )
        status = 404 if exc.status_code == 405 else exc.status_code
        return problem(code, status)
