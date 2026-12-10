"""Envoi d'e-mails transactionnels.

Deux transports, choisis par `LH_MAIL_PROVIDER` :
- `smtp` (par défaut) : Mailpit en développement et dans les tests de bout en bout ;
- `resend` : API HTTP de Resend en recette et en production (`LH_RESEND_API_KEY`).
Avec `LH_MAIL_REDIRECT_TO` (aperçus), tout e-mail part vers cette seule adresse.

Chaque e-mail part en texte et en HTML. Un échec d'envoi est journalisé et
provoque une nouvelle tentative via l'outbox durable PostgreSQL (LFS-RM-002).
"""

import asyncio
import html
import logging
import re
import uuid
from dataclasses import dataclass, field, replace
from email.message import EmailMessage
from typing import Protocol

import aiosmtplib
import httpx

from app.core.config import get_settings

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class Mail:
    to: str
    subject: str
    text: str
    # Catégorie, visible dans le tableau de bord Resend (lettres, chiffres, « _ » et « - »).
    tag: str = "transactional"
    # Libellé du bouton affiché à la place d'un lien seul sur sa ligne (version HTML).
    action_label: str = "Ouvrir le lien"
    # Clé d'idempotence : un nouvel essai du même e-mail n'en envoie pas un second.
    key: str = field(default_factory=lambda: str(uuid.uuid4()))


class Mailer(Protocol):
    async def send(self, mail: Mail) -> bool: ...


# ---------- Rendu HTML ----------

_URL = re.compile(r"https?://\S+")


def render_html(mail: Mail) -> str:
    """Version HTML sobre du texte : paragraphes, et bouton pour un lien seul sur sa ligne."""
    blocks: list[str] = []
    for paragraph in mail.text.strip().split("\n\n"):
        stripped = paragraph.strip()
        if _URL.fullmatch(stripped):
            url = html.escape(stripped, quote=True)
            blocks.append(
                f'<p style="margin:24px 0"><a href="{url}" style="background:#0b5fd1;color:#ffffff;'
                "padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;"
                f'display:inline-block">{html.escape(mail.action_label)}</a></p>'
                f'<p style="font-size:13px;color:#5b6472;word-break:break-all">'
                f'Si le bouton ne fonctionne pas, copiez cette adresse : <a href="{url}">{url}</a></p>'
            )
        else:
            lines = "<br>".join(html.escape(line) for line in stripped.split("\n"))
            blocks.append(f'<p style="margin:0 0 16px">{lines}</p>')
    body = "".join(blocks)
    return (
        '<!doctype html><html lang="fr"><body style="margin:0;background:#f5f6f8">'
        '<div style="max-width:560px;margin:0 auto;padding:32px 24px;font-family:-apple-system,'
        'Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#1a1f29">'
        '<p style="font-size:18px;font-weight:700;margin:0 0 24px;color:#0b5fd1">LearnHub</p>'
        f"{body}</div></body></html>"
    )


# ---------- SMTP (Mailpit en local) ----------


class SmtpMailer:
    async def send(self, mail: Mail) -> bool:
        settings = get_settings()
        message = EmailMessage()
        message["From"] = settings.mail_from
        message["To"] = mail.to
        message["Subject"] = mail.subject
        message.set_content(mail.text)
        message.add_alternative(render_html(mail), subtype="html")
        try:
            await aiosmtplib.send(
                message,
                hostname=settings.smtp_host,
                port=settings.smtp_port,
                username=settings.smtp_username,
                password=settings.smtp_password.get_secret_value() if settings.smtp_password else None,
                start_tls=settings.smtp_starttls,
                # Nom annoncé au serveur (EHLO). Sans lui, aiosmtplib appelle socket.getfqdn(),
                # qui peut bloquer une trentaine de secondes sous macOS (résolution inverse).
                local_hostname=settings.smtp_local_hostname,
                timeout=10,
            )
            return True
        except (aiosmtplib.SMTPException, OSError):
            log.error("Échec d'envoi SMTP de l'e-mail « %s »", mail.subject)
            return False


# ---------- Resend (recette et production) ----------


class ResendMailer:
    """Client de l'API Resend (`POST /emails`), avec nouvelles tentatives sur 429 et 5xx."""

    MAX_ATTEMPTS = 3

    def __init__(self, transport: httpx.AsyncBaseTransport | None = None, base_delay: float = 0.5) -> None:
        self._transport = transport  # remplacé dans les tests
        self._base_delay = base_delay

    async def send(self, mail: Mail) -> bool:
        settings = get_settings()
        if settings.resend_api_key is None:
            log.error("LH_RESEND_API_KEY manquante : e-mail « %s » non envoyé", mail.subject)
            return False
        payload: dict[str, object] = {
            "from": settings.mail_from,
            "to": [mail.to],
            "subject": mail.subject,
            "text": mail.text,
            "html": render_html(mail),
            "tags": [{"name": "category", "value": mail.tag}],
        }
        if settings.mail_reply_to:
            payload["reply_to"] = settings.mail_reply_to
        headers = {
            "Authorization": f"Bearer {settings.resend_api_key.get_secret_value()}",
            "Idempotency-Key": mail.key,
        }
        async with httpx.AsyncClient(
            base_url=settings.resend_api_url, timeout=10, transport=self._transport
        ) as client:
            for attempt in range(1, self.MAX_ATTEMPTS + 1):
                try:
                    response = await client.post("/emails", json=payload, headers=headers)
                except httpx.HTTPError as exc:
                    retry_after, reason = None, f"erreur réseau ({type(exc).__name__})"
                else:
                    if response.is_success:
                        log.info(
                            "E-mail « %s » envoyé par Resend (%s)", mail.subject, response.json().get("id")
                        )
                        return True
                    if response.status_code != 429 and response.status_code < 500:
                        # Erreur définitive (clé invalide, domaine non vérifié, adresse refusée…).
                        log.error(
                            "Resend a refusé l'e-mail « %s » : %s %s",
                            mail.subject,
                            response.status_code,
                            response.text[:300],
                        )
                        return False
                    retry_after = _retry_after(response)
                    reason = f"HTTP {response.status_code}"
                if attempt == self.MAX_ATTEMPTS:
                    log.error("Échec d'envoi Resend de l'e-mail « %s » : %s", mail.subject, reason)
                    return False
                await asyncio.sleep(retry_after or self._base_delay * 2 ** (attempt - 1))
        return False


def _retry_after(response: httpx.Response) -> float | None:
    try:
        return min(float(response.headers["retry-after"]), 10.0)
    except (KeyError, ValueError):
        return None


# ---------- Sélection ----------


class MemoryMailer:
    """Utilisé par les tests : garde les e-mails envoyés."""

    def __init__(self) -> None:
        self.outbox: list[Mail] = []

    async def send(self, mail: Mail) -> bool:
        self.outbox.append(mail)
        return True


class RedirectMailer:
    """Envoie tout vers une seule boîte (aperçus) ; le destinataire prévu figure dans le sujet."""

    def __init__(self, inner: Mailer, address: str) -> None:
        self._inner = inner
        self._address = address

    async def send(self, mail: Mail) -> bool:
        return await self._inner.send(
            replace(mail, to=self._address, subject=f"[pour {mail.to}] {mail.subject}")
        )


def get_mailer() -> Mailer:
    settings = get_settings()
    mailer: Mailer = ResendMailer() if settings.mail_provider == "resend" else SmtpMailer()
    if settings.mail_redirect_to:
        return RedirectMailer(mailer, settings.mail_redirect_to)
    return mailer
