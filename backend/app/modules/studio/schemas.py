"""Schémas du Studio (docs/STUDIO.md)."""

import uuid
from datetime import datetime

from app.modules.catalog.models import CourseStatus
from app.modules.identity.schemas import CamelModel
from app.modules.instructor.schemas import LessonDraftOut


class StudioCourseRef(CamelModel):
    id: uuid.UUID
    slug: str
    title: str
    status: CourseStatus
    updated_at: datetime


class StudioModuleRef(CamelModel):
    id: uuid.UUID
    title: str
    position: int  # à partir de 1


class StudioLessonOut(CamelModel):
    """Leçon complète pour l'éditeur : contenu (images avec clé et URL signée), quiz avec les bonnes
    réponses, ressources, vidéo ; et son contexte dans le programme."""

    course: StudioCourseRef
    module: StudioModuleRef
    lesson: LessonDraftOut
    position: int  # dans le module, à partir de 1
    previous_lesson_id: uuid.UUID | None
    next_lesson_id: uuid.UUID | None
