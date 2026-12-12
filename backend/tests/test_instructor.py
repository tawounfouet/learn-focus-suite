"""Jalon J3, lot 1 : éditeur de cours du formateur (R9, R10, R11)."""

import secrets
from typing import Any

import httpx
import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.catalog.models import Course, CourseStatus, Lesson
from app.modules.instructor.service import slugify
from app.modules.notifications.models import Notification
from app.scripts.seed import seed_database
from tests.helpers import csrf, login

SEED_PASSWORD = "Pw-" + secrets.token_urlsafe(16)
INSTRUCTOR = "jean.martin@example.com"
OTHER_INSTRUCTOR = "anne.richard@example.com"
LEARNER = "marie.dupont@example.com"
ADMIN = "camille.laurent@example.com"
DESCRIPTION = "Un cours pratique pour apprendre pas à pas, avec des exercices et des quiz corrigés."


@pytest.fixture
async def seeded(db: AsyncSession) -> None:
    await seed_database(db, SEED_PASSWORD)
    await db.commit()


async def _as(client: httpx.AsyncClient, email: str) -> dict[str, str]:
    client.cookies.clear()
    response = await login(client, email, SEED_PASSWORD)
    assert response.status_code == 200, response.text
    return csrf(response.json())


def _draft(**overrides: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "title": "Docker pour les data scientists",
        "subtitle": "Des conteneurs sans douleur",
        "description": DESCRIPTION,
        "category": "Cloud",
        "level": "beginner",
        "tags": ["docker", "docker", "devops"],
        "objectives": ["Écrire un Dockerfile", ""],
        "priceCents": 0,
        "modules": [
            {
                "title": "Introduction",
                "lessons": [
                    {"title": "Bienvenue", "type": "video", "durationMin": 5, "access": "public"},
                    {
                        "title": "Premier quiz",
                        "type": "quiz",
                        "durationMin": 10,
                        "quiz": [
                            {
                                "prompt": "Une image est…",
                                "options": ["un modèle", "un conteneur"],
                                "answerIndex": 0,
                            }
                        ],
                    },
                ],
            }
        ],
    }
    body.update(overrides)
    return body


async def _create(client: httpx.AsyncClient, headers: dict[str, str], **overrides: Any) -> dict[str, Any]:
    response = await client.post("/api/v1/instructor/courses", json=_draft(**overrides), headers=headers)
    assert response.status_code == 201, response.text
    data: dict[str, Any] = response.json()
    return data


def _to_body(draft: dict[str, Any]) -> dict[str, Any]:
    """Réponse de l'API → corps d'enregistrement, identifiants compris."""
    course = draft["course"]
    return {
        "title": course["title"],
        "subtitle": course["subtitle"],
        "description": course["description"],
        "category": course["category"],
        "level": course["level"],
        "tags": course["tags"],
        "objectives": course["objectives"],
        "priceCents": course["priceCents"],
        "modules": [
            {
                "id": m["id"],
                "title": m["title"],
                "lessons": [
                    {
                        "id": lesson["id"],
                        "title": lesson["title"],
                        "type": lesson["type"],
                        "durationMin": lesson["durationMin"],
                    }
                    for lesson in m["lessons"]
                ],
            }
            for m in draft["modules"]
        ],
    }


@pytest.mark.usefixtures("seeded")
async def test_create_course_as_draft(client: httpx.AsyncClient) -> None:
    headers = await _as(client, INSTRUCTOR)
    draft = await _create(client, headers)
    course = draft["course"]
    assert course["status"] == "draft"
    assert course["slug"] == "docker-pour-les-data-scientists"
    assert course["tags"] == ["docker", "devops"]
    assert course["objectives"] == ["Écrire un Dockerfile"]
    assert course["priceCents"] is None  # 0 : gratuit
    [module] = draft["modules"]
    welcome, quiz = module["lessons"]
    assert welcome["access"] == "public"
    assert "à compléter par le formateur" in welcome["content"][0]["text"]
    assert quiz["access"] == "enrolled"
    assert quiz["quiz"][0]["answerIndex"] == 0

    # Deuxième cours du même titre : slug distinct ; hors catalogue tant qu'il n'est pas publié.
    second = await _create(client, headers)
    assert second["course"]["slug"] == "docker-pour-les-data-scientists-2"
    catalog = (await client.get("/api/v1/courses", params={"q": "Docker"})).json()
    assert catalog["items"] == []

    rows = (await client.get("/api/v1/instructor/courses")).json()
    assert rows[0]["course"]["id"] == second["course"]["id"]  # plus récent d'abord
    assert {r["course"]["status"] for r in rows} >= {"published", "draft", "review"}
    assert all(r["course"]["instructorId"] == course["instructorId"] for r in rows)
    python = next(r for r in rows if r["course"]["slug"] == "python-data-science")
    assert python["learnerCount"] == 10
    assert python["completionRate"] == 0
    assert python["revenueCents"] == 0


@pytest.mark.usefixtures("seeded")
async def test_update_keeps_identifiers_and_published_status(
    client: httpx.AsyncClient, db: AsyncSession
) -> None:
    headers = await _as(client, INSTRUCTOR)
    python_id = (await client.get("/api/v1/courses/python-data-science")).json()["course"]["id"]
    draft = (await client.get(f"/api/v1/instructor/courses/{python_id}")).json()
    body = _to_body(draft)
    lesson_ids = [lesson["id"] for m in body["modules"] for lesson in m["lessons"]]
    quiz_before = await db.scalar(select(func.count()).select_from(Lesson).where(Lesson.type == "quiz"))

    # Renommer, réordonner deux modules, déplacer une leçon, en ajouter une.
    body["title"] = "Python pour la data science, édition 2027"
    body["modules"][0], body["modules"][1] = body["modules"][1], body["modules"][0]
    moved = body["modules"][1]["lessons"].pop()
    body["modules"][0]["lessons"].insert(0, moved)
    body["modules"][0]["lessons"].append({"title": "Nouvelle leçon", "type": "reading", "durationMin": 8})
    response = await client.put(f"/api/v1/instructor/courses/{python_id}", json=body, headers=headers)
    assert response.status_code == 200, response.text
    saved = response.json()
    assert saved["course"]["status"] == "published"  # R10
    assert saved["course"]["title"] == "Python pour la data science, édition 2027"
    saved_ids = [lesson["id"] for m in saved["modules"] for lesson in m["lessons"]]
    assert set(lesson_ids) <= set(saved_ids)
    assert saved["modules"][0]["lessons"][0]["id"] == moved["id"]
    assert saved["modules"][0]["id"] == body["modules"][0]["id"]
    # Contenus, quiz et accès des leçons existantes conservés quand le corps ne les donne pas.
    assert (
        await db.scalar(select(func.count()).select_from(Lesson).where(Lesson.type == "quiz")) == quiz_before
    )
    detail = (await client.get("/api/v1/courses/python-data-science")).json()
    assert detail["modules"][0]["lessons"][0]["id"] == moved["id"]
    assert detail["lessonIds"][0] == moved["id"]


@pytest.mark.usefixtures("seeded")
async def test_followed_lesson_cannot_be_deleted(client: httpx.AsyncClient) -> None:
    learner = await _as(client, LEARNER)
    python = (await client.get("/api/v1/courses/python-data-science")).json()
    course_id, first_lesson = python["course"]["id"], python["lessonIds"][0]
    await client.post(f"/api/v1/courses/{course_id}/enrollments", headers=learner)
    response = await client.put(
        f"/api/v1/me/courses/{course_id}/lessons/{first_lesson}/completion",
        json={"completed": True},
        headers=learner,
    )
    assert response.status_code == 200

    headers = await _as(client, INSTRUCTOR)
    body = _to_body((await client.get(f"/api/v1/instructor/courses/{course_id}")).json())
    body["modules"][0]["lessons"] = [
        lesson for lesson in body["modules"][0]["lessons"] if lesson["id"] != first_lesson
    ]
    response = await client.put(f"/api/v1/instructor/courses/{course_id}", json=body, headers=headers)
    assert response.status_code == 409
    assert response.json()["code"] == "lesson_in_use"
    # Rien n'a changé.
    assert (await client.get("/api/v1/courses/python-data-science")).json()["lessonIds"][0] == first_lesson


@pytest.mark.usefixtures("seeded")
async def test_lesson_details_quiz_and_resources(client: httpx.AsyncClient) -> None:
    headers = await _as(client, INSTRUCTOR)
    draft = await _create(client, headers)
    course_id = draft["course"]["id"]
    body = _to_body(draft)
    quiz_lesson = draft["modules"][0]["lessons"][1]
    question_id = quiz_lesson["quiz"][0]["id"]
    body["modules"][0]["lessons"][0].update(
        summary="Présentation",
        content=[{"type": "heading", "text": "Bonjour"}, {"type": "list", "items": ["a", "b"]}],
        resources=[{"name": "Documentation", "kind": "link", "url": "https://docs.docker.com"}],
    )
    body["modules"][0]["lessons"][1]["quiz"] = [
        {
            "id": question_id,
            "prompt": "Une image est…",
            "options": ["un modèle", "un conteneur", "un VM"],
            "answerIndex": 0,
        },
        {
            "prompt": "Un conteneur partage…",
            "options": ["le noyau", "rien"],
            "answerIndex": 0,
            "explanation": "Oui.",
        },
    ]
    saved = (await client.put(f"/api/v1/instructor/courses/{course_id}", json=body, headers=headers)).json()
    welcome, quiz = saved["modules"][0]["lessons"]
    assert welcome["summary"] == "Présentation"
    assert welcome["content"][1] == {"type": "list", "items": ["a", "b"], "ordered": False}  # normalisé
    assert welcome["resources"][0]["url"] == "https://docs.docker.com"
    assert quiz["quiz"][0]["id"] == question_id
    assert len(quiz["quiz"]) == 2

    # Retirer une question, et refuser les données invalides.
    body["modules"][0]["lessons"][1]["quiz"] = body["modules"][0]["lessons"][1]["quiz"][1:]
    saved = (await client.put(f"/api/v1/instructor/courses/{course_id}", json=body, headers=headers)).json()
    assert [q["prompt"] for q in saved["modules"][0]["lessons"][1]["quiz"]] == ["Un conteneur partage…"]
    for broken in (
        {"quiz": [{"prompt": "Question ?", "options": ["a", "b"], "answerIndex": 2}]},
        {"content": [{"type": "script", "text": "x"}]},
        {"resources": [{"name": "Fichier", "kind": "pdf"}]},
        {"resources": [{"name": "Lien", "kind": "link", "url": "http://exemple.fr"}]},
    ):
        bad = _to_body(saved)
        bad["modules"][0]["lessons"][1].update(broken)
        response = await client.put(f"/api/v1/instructor/courses/{course_id}", json=bad, headers=headers)
        assert response.status_code == 422, broken


@pytest.mark.usefixtures("seeded")
async def test_submit_review_and_lifecycle(client: httpx.AsyncClient, db: AsyncSession) -> None:
    headers = await _as(client, INSTRUCTOR)
    draft = await _create(client, headers)
    course_id = draft["course"]["id"]

    submitted = await client.post(f"/api/v1/instructor/courses/{course_id}/submit", headers=headers)
    assert submitted.status_code == 200
    assert submitted.json()["course"]["status"] == "review"
    admin_notes = list(
        await db.scalars(select(Notification.title).where(Notification.link == "/studio/moderation"))
    )
    assert admin_notes == ["Nouveau cours à modérer"]
    # En modération : ni modification, ni nouvelle soumission, ni archivage.
    put = await client.put(f"/api/v1/instructor/courses/{course_id}", json=_draft(), headers=headers)
    assert put.json()["code"] == "course_in_review"
    again = await client.post(f"/api/v1/instructor/courses/{course_id}/submit", headers=headers)
    assert again.json()["code"] == "conflict"
    archive = await client.post(f"/api/v1/instructor/courses/{course_id}/archive", headers=headers)
    assert archive.json()["code"] == "course_in_review"

    # Revue facultative d'un cours publié (R11) : une seule à la fois, le cours reste en ligne.
    python_id = (await client.get("/api/v1/courses/python-data-science")).json()["course"]["id"]
    response = await client.post(f"/api/v1/instructor/courses/{python_id}/request-review", headers=headers)
    assert response.status_code == 200
    assert response.json()["revisionRequestedAt"] is not None
    assert response.json()["course"]["status"] == "published"
    again = await client.post(f"/api/v1/instructor/courses/{python_id}/request-review", headers=headers)
    assert again.status_code == 409

    # Archivage : hors catalogue, les inscrits gardent l'accès ; restauration en brouillon.
    archived = await client.post(f"/api/v1/instructor/courses/{python_id}/archive", headers=headers)
    assert archived.json()["course"]["status"] == "archived"
    assert all(
        c["course"]["slug"] != "python-data-science"
        for c in (await client.get("/api/v1/courses")).json()["items"]
    )
    await _as(client, "apprenant.demo01@example.com")
    assert (await client.get("/api/v1/courses/python-data-science")).status_code == 200
    headers = await _as(client, INSTRUCTOR)
    restored = await client.post(f"/api/v1/instructor/courses/{python_id}/unarchive", headers=headers)
    assert restored.json()["course"]["status"] == "draft"
    assert (
        await client.post(f"/api/v1/instructor/courses/{python_id}/unarchive", headers=headers)
    ).status_code == 409


@pytest.mark.usefixtures("seeded")
async def test_submit_requires_a_lesson(client: httpx.AsyncClient) -> None:
    headers = await _as(client, INSTRUCTOR)
    draft = await _create(client, headers, modules=[{"title": "Vide pour l'instant", "lessons": []}])
    response = await client.post(
        f"/api/v1/instructor/courses/{draft['course']['id']}/submit", headers=headers
    )
    assert response.status_code == 422


@pytest.mark.usefixtures("seeded")
async def test_duplicate_copies_content_not_learners(client: httpx.AsyncClient, db: AsyncSession) -> None:
    headers = await _as(client, INSTRUCTOR)
    python = (await client.get("/api/v1/courses/python-data-science")).json()
    source = (await client.get(f"/api/v1/instructor/courses/{python['course']['id']}")).json()
    response = await client.post(
        f"/api/v1/instructor/courses/{python['course']['id']}/duplicate", headers=headers
    )
    assert response.status_code == 201
    copy = response.json()
    assert copy["course"]["title"].endswith("(copie)")
    assert copy["course"]["status"] == "draft"
    assert copy["course"]["reviewCount"] == 0
    assert copy["course"]["rating"] is None
    assert [len(m["lessons"]) for m in copy["modules"]] == [len(m["lessons"]) for m in source["modules"]]
    source_lessons = [lesson for m in source["modules"] for lesson in m["lessons"]]
    copy_lessons = [lesson for m in copy["modules"] for lesson in m["lessons"]]
    assert {lesson["id"] for lesson in source_lessons}.isdisjoint({lesson["id"] for lesson in copy_lessons})
    assert [lesson["quiz"] and len(lesson["quiz"]) for lesson in copy_lessons] == [
        lesson["quiz"] and len(lesson["quiz"]) for lesson in source_lessons
    ]
    # Chaque leçon vidéo garde une vidéo, distincte de l'original.
    videos = [lesson["videoId"] for lesson in copy_lessons if lesson["videoId"]]
    assert len(videos) == len([lesson for lesson in source_lessons if lesson["videoId"]])
    assert set(videos).isdisjoint({lesson["videoId"] for lesson in source_lessons})
    rows = (await client.get("/api/v1/instructor/courses")).json()
    copy_row = next(r for r in rows if r["course"]["id"] == copy["course"]["id"])
    assert copy_row["learnerCount"] == 0
    assert (
        await db.scalar(select(Course.status).where(Course.id == copy["course"]["id"])) is CourseStatus.DRAFT
    )


@pytest.mark.usefixtures("seeded")
async def test_access_rules(client: httpx.AsyncClient) -> None:
    learner = await _as(client, LEARNER)
    assert (await client.get("/api/v1/instructor/courses")).status_code == 403
    assert (
        await client.post("/api/v1/instructor/courses", json=_draft(), headers=learner)
    ).status_code == 403

    headers = await _as(client, INSTRUCTOR)
    course_id = (await _create(client, headers))["course"]["id"]
    # Un autre formateur ne voit ni ne modifie ce cours.
    other = await _as(client, OTHER_INSTRUCTOR)
    assert (await client.get(f"/api/v1/instructor/courses/{course_id}")).status_code == 404
    response = await client.put(f"/api/v1/instructor/courses/{course_id}", json=_draft(), headers=other)
    assert response.status_code == 404
    assert (
        await client.post(f"/api/v1/instructor/courses/{course_id}/duplicate", headers=other)
    ).status_code == 404
    # Studio : un admin lit et modifie le cours d'un formateur (journalisé) ; le cours reste au formateur.
    admin = await _as(client, ADMIN)
    assert (await client.get(f"/api/v1/instructor/courses/{course_id}")).status_code == 200
    response = await client.put(f"/api/v1/instructor/courses/{course_id}", json=_draft(), headers=admin)
    assert response.status_code == 200
    assert response.json()["course"]["instructorId"] != (await client.get("/api/v1/me")).json()["id"]
    log = (await client.get("/api/v1/admin/audit-log", params={"targetType": "course"})).json()["items"]
    assert log[0]["action"] == "course.edit"

    # Identifiants d'un autre cours refusés.
    headers = await _as(client, INSTRUCTOR)
    python = (await client.get("/api/v1/courses/python-data-science")).json()
    body = _draft()
    body["modules"][0]["lessons"][0]["id"] = python["lessonIds"][0]
    response = await client.put(f"/api/v1/instructor/courses/{course_id}", json=body, headers=headers)
    assert response.status_code == 422


def test_slugify() -> None:
    assert slugify("Écrire du Python élégant !") == "ecrire-du-python-elegant"
    assert slugify("???") == "cours"
