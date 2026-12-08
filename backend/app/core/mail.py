"""Envoi d'e-mails par SMTP (Mailpit en local, fournisseur européen en production).

En J1, les e-mails partent après la validation de la transaction (tâche de fond FastAPI).
La file procrastinate, prévue au jalon J2, les rendra persistants et rejouables.
"""

import logging
from dataclasses import dataclass
from email.message import EmailMessage
from typing import Protocol

import aiosmtplib

from app.core.config import get_settings

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class Mail:
    to: str
    subject: str
    text: str


class Mailer(Protocol):
    async def send(self, mail: Mail) -> None: ...


class SmtpMailer:
    async def send(self, mail: Mail) -> None:
        settings = get_settings()
        message = EmailMessage()
        message["From"] = settings.mail_from
        message["To"] = mail.to
        message["Subject"] = mail.subject
        message.set_content(mail.text)
        try:
            await aiosmtplib.send(
                message,
                hostname=settings.smtp_host,
                port=settings.smtp_port,
                username=settings.smtp_username,
                password=settings.smtp_password.get_secret_value() if settings.smtp_password else None,
                start_tls=settings.smtp_starttls,
                timeout=10,
            )
        except (aiosmtplib.SMTPException, OSError):
            # Ne jamais faire échouer la requête : l'utilisateur peut redemander l'e-mail.
            log.exception("Échec d'envoi de l'e-mail « %s »", mail.subject)


class MemoryMailer:
    """Utilisé par les tests : garde les e-mails envoyés."""

    def __init__(self) -> None:
        self.outbox: list[Mail] = []

    async def send(self, mail: Mail) -> None:
        self.outbox.append(mail)


_mailer: Mailer = SmtpMailer()


def get_mailer() -> Mailer:
    return _mailer
