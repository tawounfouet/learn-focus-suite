"""File d'emails durable PostgreSQL : transaction, bail, retry, chiffrement pgcrypto.

Un seul événement est pris par un worker à la fois (FOR UPDATE SKIP LOCKED). Le
fournisseur reçoit la même clé d'idempotence lors d'un nouvel essai. Les garanties
sont at-least-once, pas exactly-once.
"""

import hashlib
import json
import logging
import uuid
from dataclasses import asdict
from datetime import UTC, datetime, timedelta

from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.db import get_sessionmaker
from app.core.mail import Mail, Mailer
from app.modules.notifications.models import EmailOutbox

log = logging.getLogger(__name__)
MAX_ATTEMPTS = 8
LEASE_SECONDS = 180


def _now() -> datetime:
    return datetime.now(UTC)


def _key() -> str:
    settings = get_settings()
    return (
        settings.outbox_encryption_key.get_secret_value()
        if settings.outbox_encryption_key is not None and settings.outbox_encryption_key.get_secret_value()
        else settings.secret_key.get_secret_value()
    )


async def enqueue_mail(db: AsyncSession, mail: Mail, *, ttl_seconds: int) -> uuid.UUID:
    """Enfile le message dans la transaction de l'action métier.

    Les liens de vérification / reset ne sont jamais stockés en clair dans la table.
    """
    now = _now()
    body = json.dumps(asdict(mail), ensure_ascii=False)
    ciphertext = await db.scalar(select(func.pgp_sym_encrypt(body, _key())))
    if not isinstance(ciphertext, bytes):
        raise RuntimeError("Le chiffrement pgcrypto de l'outbox a échoué.")
    row = EmailOutbox(
        event_type=mail.tag,
        recipient_hash=hashlib.sha256(mail.to.lower().encode()).hexdigest(),
        encrypted_payload=ciphertext,
        idempotency_key=mail.key,
        status="pending",
        attempts=0,
        next_attempt_at=now,
        expires_at=now + timedelta(seconds=ttl_seconds),
    )
    db.add(row)
    await db.flush()
    return row.id


async def process_outbox_batch(mailer: Mailer, *, only_id: uuid.UUID | None = None, limit: int = 20) -> int:
    """Réserve, envoie et acquitte au maximum `limit` événements arrivés à échéance."""
    now = _now()
    reserved: list[tuple[uuid.UUID, int, Mail]] = []
    async with get_sessionmaker()() as db, db.begin():
        available = or_(
            and_(EmailOutbox.status == "pending", EmailOutbox.next_attempt_at <= now),
            and_(EmailOutbox.status == "processing", EmailOutbox.lease_until <= now),
        )
        stmt = (
            select(EmailOutbox)
            .where(available, EmailOutbox.encrypted_payload.is_not(None))
            .order_by(EmailOutbox.created_at, EmailOutbox.id)
            .limit(limit)
            .with_for_update(skip_locked=True)
        )
        if only_id is not None:
            stmt = stmt.where(EmailOutbox.id == only_id)
        rows = (await db.scalars(stmt)).all()
        for row in rows:
            if row.expires_at <= now:
                row.status = "failed"
                row.last_error_code = "expired"
                row.encrypted_payload = None
                row.updated_at = now
                continue
            if row.encrypted_payload is None:
                raise RuntimeError("Événement sans contenu chiffré.")
            plaintext = await db.scalar(select(func.pgp_sym_decrypt(row.encrypted_payload, _key())))
            if not isinstance(plaintext, str):
                raise RuntimeError("Échec de déchiffrement de l'outbox.")
            data = json.loads(plaintext)
            mail = Mail(**data)
            row.status = "processing"
            row.attempts += 1
            row.lease_until = now + timedelta(seconds=LEASE_SECONDS)
            row.updated_at = now
            reserved.append((row.id, row.attempts, mail))

    for event_id, claimed_attempt, mail in reserved:
        try:
            delivered = await mailer.send(mail)
        except Exception:
            # Ne jamais envoyer de token, de lien ou de payload dans les journaux.
            log.error("Erreur non gérée du transport email (%s).", mail.tag)
            delivered = False
        async with get_sessionmaker()() as db, db.begin():
            event = await db.get(EmailOutbox, event_id, with_for_update=True)
            if event is None or event.status != "processing" or event.attempts != claimed_attempt:
                continue  # Le bail a pu être repris par un autre worker.
            event.lease_until = None
            event.updated_at = _now()
            if delivered:
                event.status = "sent"
                event.sent_at = _now()
                # Un token encore utilisable ne doit pas survivre après l'envoi.
                event.encrypted_payload = None
                event.last_error_code = None
            elif event.attempts >= MAX_ATTEMPTS or event.expires_at <= _now():
                event.status = "failed"
                event.encrypted_payload = None
                event.last_error_code = "delivery_failed"
            else:
                event.status = "pending"
                event.next_attempt_at = _now() + timedelta(
                    seconds=min(3600, 15 * (2 ** min(event.attempts - 1, 8)))
                )
                event.last_error_code = "delivery_failed"
    return len(reserved)
