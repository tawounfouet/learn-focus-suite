"""Tâches différées (ADR 0008) : une seule interface, `TaskQueue.enqueue`, quel que soit le mode.

Les tâches d'une requête ne partent que si sa transaction est validée : une inscription annulée
n'envoie pas d'e-mail. Deux modes (`LH_TASKS_MODE`) :
- `background` (serveurs) : exécutées après l'envoi de la réponse (BackgroundTasks de FastAPI) ;
- `inline` (fonctions sans état, aperçus Vercel) : exécutées avant l'envoi de la réponse, juste
  après la validation, car rien ne garantit que la fonction tourne encore après la réponse.

Les e-mails passent déjà par une file durable (outbox PostgreSQL, LFS-RM-002) : la tâche ne
fait qu'accélérer l'envoi, le worker reprend ce qui a échoué. Au jalon J2, un mode `queue`
pourra confier les autres tâches à procrastinate, dans la transaction elle-même.
"""

import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from typing import Annotated, Any

from fastapi import BackgroundTasks, Depends

from app.core.config import get_settings

log = logging.getLogger(__name__)

Task = Callable[..., Awaitable[Any]]


class TaskQueue:
    def __init__(self) -> None:
        self._pending: list[tuple[Task, tuple[Any, ...], dict[str, Any]]] = []

    def enqueue(self, func: Task, *args: Any, **kwargs: Any) -> None:
        self._pending.append((func, args, kwargs))

    def take(self) -> list[tuple[Task, tuple[Any, ...], dict[str, Any]]]:
        pending, self._pending = self._pending, []
        return pending


async def get_task_queue(background: BackgroundTasks) -> AsyncIterator[TaskQueue]:
    """File de la requête. `get_db` en dépend : sa transaction est validée AVANT la fin de cette
    dépendance (ordre inverse de création), donc les tâches ne partent qu'après la validation."""
    queue = TaskQueue()
    yield queue
    pending = queue.take()
    if get_settings().effective_tasks_mode == "inline":
        for func, args, kwargs in pending:
            try:
                await func(*args, **kwargs)
            except Exception:
                # Comme en mode background : une tâche en échec ne fait pas échouer la requête.
                log.exception("Échec de la tâche %s", getattr(func, "__qualname__", func))
    else:
        for func, args, kwargs in pending:
            background.add_task(func, *args, **kwargs)


Tasks = Annotated[TaskQueue, Depends(get_task_queue, scope="function")]
