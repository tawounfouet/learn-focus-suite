"""Worker : python -m app.scripts.worker.

Deux boucles dans un même processus :
- la file des e-mails (outbox PostgreSQL), relevée toutes les 1 à 3 secondes ;
- procrastinate, qui lance les tâches planifiées (rappels, nettoyage) et les exécute.
SIGTERM ou SIGINT arrête procrastinate proprement, puis la boucle des e-mails.
"""

import asyncio
import contextlib
import logging

from app.core.config import get_settings
from app.core.db import dispose_engine, get_engine
from app.core.jobs import jobs
from app.core.mail import Mailer, get_mailer
from app.core.observability import configure_logging, init_sentry, init_tracing, trace_engine
from app.modules.notifications.outbox import process_outbox_batch

log = logging.getLogger(__name__)


async def outbox_loop(mailer: Mailer) -> None:
    while True:
        try:
            processed = await process_outbox_batch(mailer)
        except Exception:
            # Ne pas journaliser l'exception brute, qui pourrait contenir des
            # paramètres SQL chiffrés ou des informations d'identité.
            log.error("Le traitement de l'outbox a échoué. Reprise dans 5 secondes.")
            await asyncio.sleep(5)
            continue
        await asyncio.sleep(1 if processed else 3)


async def main() -> None:
    settings = get_settings()
    configure_logging(settings, "worker")
    init_sentry(settings, "worker")
    if init_tracing(settings, "worker"):
        trace_engine(get_engine())
    outbox = asyncio.create_task(outbox_loop(get_mailer()))
    try:
        async with jobs.open_async():
            # Les tâches réussies sont supprimées : la table ne garde que les échecs à examiner.
            await jobs.run_worker_async(name="learnhub", delete_jobs="successful")
    finally:
        outbox.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await outbox
        await dispose_engine()


if __name__ == "__main__":
    asyncio.run(main())
