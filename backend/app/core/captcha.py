"""Vérification Friendly Captcha. Désactivée en développement et en test (aucune clé configurée)."""

import logging

import httpx

from app.core.config import get_settings
from app.core.errors import validation_error

log = logging.getLogger(__name__)


async def verify_captcha(token: str | None) -> None:
    settings = get_settings()
    if not settings.captcha_enabled:
        return
    if not token:
        raise validation_error("Merci de valider le contrôle anti-robot.", "captchaToken")
    if settings.captcha_api_key is None:
        return
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            response = await client.post(
                settings.captcha_verify_url,
                headers={"X-API-Key": settings.captcha_api_key.get_secret_value()},
                json={"response": token, "sitekey": settings.captcha_sitekey},
            )
    except httpx.HTTPError:
        # Service indisponible : on laisse passer plutôt que de bloquer toutes les inscriptions.
        log.warning("Friendly Captcha injoignable, inscription acceptée sans vérification.")
        return
    if response.status_code == 200 and response.json().get("success") is True:
        return
    raise validation_error("Le contrôle anti-robot a échoué. Réessayez.", "captchaToken")
