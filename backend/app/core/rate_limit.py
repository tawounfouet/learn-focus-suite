"""Limites de débit en mémoire, par processus.

Suffisant tant que l'API tourne en un seul processus (v1 sur un VPS). À remplacer par un
compteur partagé (table PostgreSQL ou Redis) avant de lancer plusieurs instances.
"""

import time
from collections import defaultdict, deque

from fastapi import Request

from app.core.config import get_settings
from app.core.errors import ApiError


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def hit(self, key: str, limit: int, window_s: int) -> None:
        if not get_settings().rate_limit_enabled:
            return
        now = time.monotonic()
        hits = self._hits[key]
        while hits and hits[0] <= now - window_s:
            hits.popleft()
        if len(hits) >= limit:
            retry_after = max(1, int(hits[0] + window_s - now) + 1)
            raise ApiError(
                "rate_limited",
                429,
                "Trop de tentatives. Réessayez dans quelques instants.",
                headers={"Retry-After": str(retry_after)},
            )
        hits.append(now)

    def reset(self) -> None:
        self._hits.clear()


limiter = RateLimiter()


def client_ip(request: Request) -> str:
    # Derrière le proxy de Kamal, uvicorn est lancé avec --proxy-headers : request.client est fiable.
    return request.client.host if request.client else "inconnu"
