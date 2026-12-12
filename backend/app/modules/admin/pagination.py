"""Curseur keyset (date, identifiant) partagé par les listes d'administration."""

import base64
import json
import uuid
from datetime import datetime

from app.core.errors import ApiError


def encode_cursor(moment: datetime, item_id: uuid.UUID) -> str:
    return base64.urlsafe_b64encode(json.dumps([moment.isoformat(), str(item_id)]).encode()).decode()


def decode_cursor(cursor: str) -> tuple[datetime, uuid.UUID]:
    try:
        moment, item_id = json.loads(base64.urlsafe_b64decode(cursor.encode()))
        return datetime.fromisoformat(moment), uuid.UUID(item_id)
    except (ValueError, TypeError) as exc:
        raise ApiError("validation_error", 422, "Curseur invalide.") from exc
