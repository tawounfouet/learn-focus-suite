"""Données de démonstration (hors production) : `python -m app.scripts.seed`.

- Les trois comptes de la maquette : Marie Dupont (apprenante), Jean Martin (formateur),
  Camille Laurent (administratrice).
- Le catalogue de la maquette (10 cours, leurs formateurs, modules, leçons, quiz et ressources),
  lu dans `demo_catalog.json`. Ce fichier est produit côté front par
  `npx tsx scripts/export-demo-catalog.ts`.

Le script est idempotent : relancé, il ne crée pas de doublon.

Le mot de passe vient de `LH_SEED_PASSWORD` (environnement ou `.env`). Sans cette variable, un mot
de passe aléatoire est généré et affiché une seule fois : aucun mot de passe n'est écrit dans le dépôt.
"""

import asyncio
import json
import secrets
from datetime import timedelta
from importlib import resources
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.db import dispose_engine, get_sessionmaker
from app.core.security import hash_password
from app.modules.catalog.models import (
    Course,
    CourseLevel,
    CourseStatus,
    Lesson,
    LessonAccess,
    LessonType,
    Module,
    QuizQuestion,
    Resource,
    ResourceKind,
    Video,
    VideoStatus,
    VideoTier,
)
from app.modules.identity.models import DEFAULT_PREFERENCES, User, UserRole
from app.modules.identity.service import utcnow

DEMO_ACCOUNTS = (
    ("Marie", "Dupont", "marie.dupont@example.com", UserRole.LEARNER),
    ("Jean", "Martin", "jean.martin@example.com", UserRole.INSTRUCTOR),
    ("Camille", "Laurent", "camille.laurent@example.com", UserRole.ADMIN),
)

# Vidéo de démonstration servie par le front (une clé qui commence par « / » est un fichier statique).
DEMO_VIDEO = "/videos/lecon-demo.mp4"


async def _ensure_user(
    db: AsyncSession,
    *,
    first_name: str,
    last_name: str,
    email: str,
    role: UserRole,
    password_hash: str,
    bio: str = "",
) -> tuple[User, bool]:
    user = await db.scalar(select(User).where(User.email == email))
    if user is not None:
        return user, False
    user = User(
        email=email,
        first_name=first_name,
        last_name=last_name,
        role=role,
        bio=bio,
        password_hash=password_hash,
        email_verified_at=utcnow(),
        preferences=dict(DEFAULT_PREFERENCES),
        interests=[],
    )
    db.add(user)
    await db.flush()
    return user, True


def _load_catalog() -> dict[str, Any]:
    text = resources.files("app.scripts").joinpath("demo_catalog.json").read_text(encoding="utf-8")
    data: dict[str, Any] = json.loads(text)
    return data


async def _seed_course(db: AsyncSession, data: dict[str, Any], instructor: User) -> None:
    now = utcnow()
    created = now - timedelta(days=data["createdDaysAgo"])
    published = (
        now - timedelta(days=data["publishedDaysAgo"]) if data["publishedDaysAgo"] is not None else None
    )
    course = Course(
        slug=data["key"],
        title=data["title"],
        subtitle=data["subtitle"],
        description=data["description"],
        category=data["category"],
        level=CourseLevel(data["level"]),
        tags=data["tags"],
        objectives=data["objectives"],
        price_cents=round(data["priceEur"] * 100) if data["priceEur"] else None,
        status=CourseStatus(data["status"]),
        instructor_id=instructor.id,
        cover_key=data["cover"],
        # Notes de la maquette, en attendant les vrais avis (jalon J2).
        rating_avg=data["rating"],
        review_count=data["reviewCount"],
        created_at=created,
        updated_at=published or created,
        published_at=published,
    )
    db.add(course)
    await db.flush()

    for m_index, module_data in enumerate(data["modules"]):
        module = Module(course_id=course.id, title=module_data["title"], position=m_index)
        db.add(module)
        await db.flush()
        for l_index, lesson_data in enumerate(module_data["lessons"]):
            lesson_type = LessonType(lesson_data["type"])
            video = None
            if lesson_type is LessonType.VIDEO:
                video = Video(
                    owner_id=instructor.id,
                    tier=VideoTier.ENROLLED,
                    storage_key=DEMO_VIDEO,
                    status=VideoStatus.READY,
                )
                db.add(video)
                await db.flush()
            lesson = Lesson(
                module_id=module.id,
                course_id=course.id,
                title=lesson_data["title"],
                type=lesson_type,
                duration_min=lesson_data["durationMin"],
                summary=lesson_data["summary"],
                content=lesson_data["content"],
                video_id=video.id if video else None,
                position=l_index,
                # Première leçon de chaque cours : aperçu gratuit, consultable sans inscription.
                access=LessonAccess.PUBLIC if m_index == 0 and l_index == 0 else LessonAccess.ENROLLED,
            )
            db.add(lesson)
            await db.flush()
            for q_index, q in enumerate(lesson_data["quiz"]):
                db.add(
                    QuizQuestion(
                        lesson_id=lesson.id,
                        prompt=q["prompt"],
                        options=q["options"],
                        answer_index=q["answerIndex"],
                        explanation=q["explanation"],
                        position=q_index,
                    )
                )
            for r in lesson_data["resources"]:
                url = r["url"]
                is_static = url.startswith("/")
                db.add(
                    Resource(
                        lesson_id=lesson.id,
                        name=r["name"],
                        kind=ResourceKind(r["kind"]),
                        storage_key=url if is_static else None,
                        url=None if is_static else url,
                    )
                )
    await db.flush()


async def seed_database(db: AsyncSession, password: str) -> list[str]:
    """Crée les comptes et le catalogue manquants. Renvoie la liste des éléments créés."""
    created: list[str] = []
    password_hash = hash_password(password)
    for first_name, last_name, email, role in DEMO_ACCOUNTS:
        _, is_new = await _ensure_user(
            db,
            first_name=first_name,
            last_name=last_name,
            email=email,
            role=role,
            password_hash=password_hash,
        )
        if is_new:
            created.append(f"compte {email} ({role.value})")

    catalog = _load_catalog()
    instructors: dict[str, User] = {}
    for item in catalog["instructors"]:
        user, is_new = await _ensure_user(
            db,
            first_name=item["firstName"],
            last_name=item["lastName"],
            email=item["email"],
            role=UserRole.INSTRUCTOR,
            password_hash=password_hash,
            bio=item["bio"],
        )
        if not user.bio and item["bio"]:
            user.bio = item["bio"]
        instructors[item["key"]] = user
        if is_new:
            created.append(f"formateur {item['email']}")

    for course_data in catalog["courses"]:
        if await db.scalar(select(Course.id).where(Course.slug == course_data["key"])):
            continue
        await _seed_course(db, course_data, instructors[course_data["instructor"]])
        created.append(f"cours {course_data['key']}")
    return created


async def seed() -> None:
    settings = get_settings()
    if settings.environment == "production":
        raise SystemExit("Refusé : pas de données de démonstration en production.")
    configured = settings.seed_password.get_secret_value() if settings.seed_password else None
    password = configured or secrets.token_urlsafe(12)
    async with get_sessionmaker()() as db, db.begin():
        created = await seed_database(db, password)
    for line in created:
        print(f"Créé : {line}")
    if not created:
        print("Données de démonstration déjà présentes.")
    elif not configured and any(line.startswith("compte") for line in created):
        print(f"Mot de passe des comptes de démonstration : {password}")
    await dispose_engine()


if __name__ == "__main__":
    asyncio.run(seed())
