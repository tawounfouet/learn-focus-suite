"""Routes du Studio (docs/STUDIO.md, section 7)."""

import uuid

from fastapi import APIRouter

from app.core.db import DbSession
from app.modules.identity.deps import InstructorAuth
from app.modules.instructor.schemas import LessonIn
from app.modules.studio import service
from app.modules.studio.schemas import StudioLessonOut

router = APIRouter(prefix="/studio", tags=["Studio"])


@router.get("/lessons/{lesson_id}", response_model=StudioLessonOut)
async def get_lesson(lesson_id: uuid.UUID, auth: InstructorAuth, db: DbSession) -> StudioLessonOut:
    return await service.get_lesson(db, auth.user, lesson_id)


@router.put("/lessons/{lesson_id}", response_model=StudioLessonOut)
async def update_lesson(
    lesson_id: uuid.UUID, body: LessonIn, auth: InstructorAuth, db: DbSession
) -> StudioLessonOut:
    """Enregistre la leçon (titre, type, accès, durée, résumé, contenu, quiz, ressources, vidéo).
    Les champs absents gardent leur valeur ; `id` est ignoré."""
    return await service.update_lesson(db, auth.user, lesson_id, body)
