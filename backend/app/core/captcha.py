"""Vérification Friendly Captcha : échoue en mode fermé en cas de panne du fournisseur."""

import logging

import httpx

from app.core.config import get_settings
from app.core.errors import ApiError, validation_error

log = logging.getLogger(__name__)


def _unavailable() -> ApiError:
    return ApiError(
        "captcha_unavailable",
        503,
        "Le contrôle anti-robot est momentanément indisponible. Réessayez plus tard.",
        headers={"Retry-After": "30"},
    )


async def verify_captcha(token: str | None) -> None:
    settings = get_settings()
    if not settings.captcha_enabled:
        # Seuls le développement, les tests et les aperçus (réservés à l'équipe) s'en passent.
        # get_settings refuse normalement de démarrer en staging/production sans clés.
        if settings.captcha_required:
            raise _unavailable()
        return
    if not token:
        raise validation_error("Merci de valider le contrôle anti-robot.", "captchaToken")
    if settings.captcha_api_key is None:
        raise _unavailable()
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            response = await client.post(
                settings.captcha_verify_url,
                headers={"X-API-Key": settings.captcha_api_key.get_secret_value()},
                json={"response": token, "sitekey": settings.captcha_sitekey},
            )
    except httpx.RequestError:
        log.warning("Friendly Captcha injoignable : inscription refusée (fail-closed).")
        raise _unavailable() from None

    if response.status_code == 200:
        try:
            result = response.json()
        except ValueError:
            log.error("Friendly Captcha : réponse JSON invalide.")
            raise _unavailable() from None
        if not isinstance(result, dict) or not isinstance(result.get("success"), bool):
            log.error("Friendly Captcha : format de réponse inattendu.")
            raise _unavailable()
        if result["success"]:
            return
        raise validation_error("Le contrôle anti-robot a échoué. Réessayez.", "captchaToken")

    # Une erreur fournisseur n'est pas assimilée à un refus de jeton.
    if response.status_code == 400:
        raise validation_error("Le contrôle anti-robot a échoué. Réessayez.", "captchaToken")
    log.warning("Friendly Captcha : HTTP %s, inscription refusée.", response.status_code)
    raise _unavailable()
