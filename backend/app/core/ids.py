"""Identifiants UUID v7 (triables par date de création). PostgreSQL 16 n'a pas de fonction native."""

import uuid

from uuid_utils.compat import uuid7


def new_id() -> uuid.UUID:
    return uuid7()
