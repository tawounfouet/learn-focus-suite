"""MAIL-01..07 : outbox transactionnelle, récupération, concurrence et confidentialité."""

import asyncio
from datetime import timedelta

from sqlalchemy import func, select

from app.core.db import get_sessionmaker
from app.core.mail import Mail, MemoryMailer
from app.modules.notifications.models import EmailOutbox
from app.modules.notifications.outbox import enqueue_mail, process_outbox_batch


async def test_rollback_discards_pending_message() -> None:
    try:
        async with get_sessionmaker()() as db, db.begin():
            await enqueue_mail(db, Mail(to="test@example.com", subject="X", text="Hello"), ttl_seconds=3600)
            raise RuntimeError("simulate rollback")
    except RuntimeError:
        pass
    async with get_sessionmaker()() as db:
        assert await db.scalar(select(func.count()).select_from(EmailOutbox)) == 0


async def test_committed_message_survives_without_background_task() -> None:
    message = Mail(to="test@example.com", subject="Vérification", text="token=secret123")
    async with get_sessionmaker()() as db, db.begin():
        event_id = await enqueue_mail(db, message, ttl_seconds=3600)
        row = await db.get(EmailOutbox, event_id)
        assert row is not None
        assert row.encrypted_payload is not None
        assert b"secret123" not in row.encrypted_payload
    mailer = MemoryMailer()
    assert await process_outbox_batch(mailer) == 1
    assert [m.key for m in mailer.outbox] == [message.key]
    async with get_sessionmaker()() as db:
        row = await db.get(EmailOutbox, event_id)
        assert row is not None
        assert row.status == "sent"
        assert row.encrypted_payload is None
        assert row.sent_at is not None


async def test_multiple_workers_claim_once() -> None:
    async with get_sessionmaker()() as db, db.begin():
        await enqueue_mail(db, Mail(to="test@example.com", subject="X", text="Hello"), ttl_seconds=3600)
    mailer = MemoryMailer()
    counts = await asyncio.gather(process_outbox_batch(mailer), process_outbox_batch(mailer))
    assert sum(counts) == 1
    assert len(mailer.outbox) == 1


async def test_retries_preserve_idempotency_key() -> None:
    message = Mail(to="test@example.com", subject="X", text="Hello")
    async with get_sessionmaker()() as db, db.begin():
        event_id = await enqueue_mail(db, message, ttl_seconds=3600)

    class FailingMailer:
        async def send(self, mail: Mail) -> bool:
            return False

    assert await process_outbox_batch(FailingMailer()) == 1
    async with get_sessionmaker()() as db, db.begin():
        row = await db.get(EmailOutbox, event_id)
        assert row is not None
        assert row.status == "pending"
        assert row.attempts == 1
        row.next_attempt_at -= timedelta(minutes=5)
    mailer = MemoryMailer()
    assert await process_outbox_batch(mailer) == 1
    assert mailer.outbox[0].key == message.key


async def test_expired_token_email_is_never_sent() -> None:
    async with get_sessionmaker()() as db, db.begin():
        event_id = await enqueue_mail(
            db, Mail(to="test@example.com", subject="X", text="expired token"), ttl_seconds=-1
        )
    mailer = MemoryMailer()
    assert await process_outbox_batch(mailer) == 0
    assert mailer.outbox == []
    async with get_sessionmaker()() as db:
        row = await db.get(EmailOutbox, event_id)
        assert row is not None
        assert row.status == "failed"
        assert row.encrypted_payload is None
