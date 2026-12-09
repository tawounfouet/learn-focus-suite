"""Worker de la file d'emails : python -m app.scripts.outbox_worker."""

import asyncio
import logging

from app.core.db import dispose_engine
from app.core.mail import get_mailer
from app.core.rate_limit import cleanup_expired_buckets
from app.modules.notifications.outbox import process_outbox_batch

log = logging.getLogger(__name__)


async def main() -> None:
    logging.basicConfig(level=logging.INFO)
    mailer = get_mailer()
    cycles = 0
    try:
        while True:
            cycles += 1
            if cycles % 600 == 0:
                await cleanup_expired_buckets()
            try:
                processed = await process_outbox_batch(mailer)
            except Exception:
                # Ne pas journaliser l'exception brute, qui pourrait contenir des
                # paramètres SQL chiffrés ou des informations d'identité.
                log.error("Le traitement de l'outbox a échoué. Reprise dans 5 secondes.")
                await asyncio.sleep(5)
                continue
            await asyncio.sleep(1 if processed else 3)
    finally:
        await dispose_engine()


if __name__ == "__main__":
    asyncio.run(main())
