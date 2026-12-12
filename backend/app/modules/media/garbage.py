"""Nettoyage du stockage : fichiers remplacés ou retirés (photos, couvertures, ressources).

Un fichier retiré est noté dans `storage_garbage` par la transaction qui le retire : rien n'est noté
si elle échoue. La tâche de nuit l'efface du stockage après un délai de grâce (les URL signées déjà
servies restent valables), sauf s'il est encore utilisé ailleurs : un cours dupliqué partage les
fichiers de l'original."""

import logging
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select, union_all
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.storage import Storage
from app.modules.catalog.models import Course, Lesson, Resource, Video
from app.modules.identity.models import User
from app.modules.media.models import StorageGarbage

log = logging.getLogger(__name__)

GRACE = timedelta(hours=24)  # au moins la durée des URL signées des images (24 h)
BATCH = 500


async def discard(db: AsyncSession, keys: Iterable[str | None]) -> None:
    """Note les fichiers retirés ; les chemins statiques (« /… », démonstration) sont ignorés."""
    rows = [{"key": k} for k in dict.fromkeys(keys) if k and not k.startswith("/")]
    if rows:
        await db.execute(insert(StorageGarbage).values(rows).on_conflict_do_nothing())


async def _still_used(db: AsyncSession, keys: list[str]) -> set[str]:
    used = union_all(
        select(User.avatar_key.label("key")).where(User.avatar_key.in_(keys)),
        select(Course.cover_key).where(Course.cover_key.in_(keys)),
        select(Resource.storage_key).where(Resource.storage_key.in_(keys)),
        select(Video.storage_key).where(Video.storage_key.in_(keys)),
    ).subquery()
    found = {k for k in await db.scalars(select(used.c.key)) if k}
    # Images du contenu des leçons (JSONB) : un cours dupliqué partage aussi ces fichiers.
    for key in set(keys) - found:
        in_lesson = await db.scalar(
            select(Lesson.id).where(Lesson.content.contains([{"type": "image", "key": key}])).limit(1)
        )
        if in_lesson is not None:
            found.add(key)
    return found


async def collect_garbage(db: AsyncSession, storage: Storage, now: datetime | None = None) -> int:
    """Efface un lot de fichiers retirés depuis plus de 24 h ; renvoie le nombre effacé.
    Un échec du stockage laisse la ligne : le fichier sera retenté la nuit suivante."""
    moment = now or datetime.now(UTC)
    keys = list(
        await db.scalars(
            select(StorageGarbage.key)
            .where(StorageGarbage.discarded_at < moment - GRACE)
            .order_by(StorageGarbage.discarded_at)
            .limit(BATCH)
        )
    )
    if not keys:
        return 0
    used = await _still_used(db, keys)
    done: list[str] = list(used)
    for key in keys:
        if key in used:
            continue
        try:
            await storage.delete(key)
        except Exception:  # réseau, droits : retenté plus tard
            log.warning("Effacement du fichier %s impossible, retenté plus tard", key, exc_info=True)
            continue
        done.append(key)
    await db.execute(delete(StorageGarbage).where(StorageGarbage.key.in_(done)))
    return len(done) - len(used)
