# LearnHub — API (backend)

API REST de LearnHub : Python 3.12, FastAPI, SQLAlchemy 2 (async), PostgreSQL 16, Alembic.
Conception : [`docs/API.md`](../docs/API.md), [`docs/DATA_MODEL.md`](../docs/DATA_MODEL.md), [`docs/STACK.md`](../docs/STACK.md).

## État (jalon J1, Socle technique)

| Élément | État |
| --- | --- |
| Projet, configuration, format d'erreur RFC 9457 | Fait |
| Docker Compose (PostgreSQL 16, Mailpit, API), Dockerfile, CI | Fait |
| Migrations : identité (`users`, `sessions`, `email_tokens`) et contenu des cours (7 tables, recherche plein texte) | Fait |
| Authentification et compte : les 12 endpoints de la section 1 de `docs/API.md` | Fait |
| Comptes de démonstration (`python -m app.scripts.seed`) | Fait |
| Catalogue en lecture (`GET /courses`), jeu de cours de démonstration | À faire |
| Client TypeScript généré et branchement du front | À faire |
| VPS Hetzner, pgBackRest, Kamal, Neon | À faire |

## Démarrer avec Docker

```bash
docker compose up          # depuis la racine du dépôt
```

- API et documentation interactive : http://localhost:8000/api/v1/docs
- E-mails envoyés (vérification, mot de passe oublié) : http://localhost:8025
- Comptes de démonstration : `marie.dupont@example.com` (apprenante), `jean.martin@example.com`
  (formateur), `camille.laurent@example.com` (administratrice). Leur mot de passe est celui de la
  variable `LH_SEED_PASSWORD` (fichier `.env` à la racine, lu par Docker Compose) ; sans elle, un mot
  de passe aléatoire est généré et affiché dans les journaux de l'API au premier démarrage.

## Démarrer sans Docker

Prérequis : [uv](https://docs.astral.sh/uv/) et un PostgreSQL 16 avec une base `learnhub`.

```bash
cd backend
cp .env.example .env
uv sync
uv run alembic upgrade head
uv run python -m app.scripts.seed
uv run uvicorn app.main:app --reload
```

## Tests et qualité

Les tests tournent contre un vrai PostgreSQL 16 (base `learnhub_test`, créée automatiquement par
Docker Compose ; sinon définir `LH_TEST_DATABASE_URL`). Ils appliquent les migrations dans les
deux sens et vérifient que les modèles et les migrations ne divergent pas.

```bash
uv run pytest
uv run ruff check . && uv run ruff format --check .
uv run mypy app tests
```

## Organisation

```text
app/
  core/            configuration, base de données, erreurs, sécurité, e-mails, limites de débit
  modules/
    identity/      comptes, sessions, authentification (models, schemas, service, router, deps)
    catalog/       modèles du contenu des cours (routes au prochain incrément)
  scripts/seed.py  comptes de démonstration
migrations/        Alembic (révisions écrites à la main, vérifiées par `alembic check`)
tests/
```

## Choix de sécurité

- **Sessions** : jeton aléatoire de 256 bits dans un cookie `HttpOnly`, `SameSite=Lax` ; seule son
  empreinte SHA-256 est stockée. Expiration après 12 h d'inactivité (30 jours avec « Se souvenir de
  moi »), 30 jours au maximum. Suspension, changement de mot de passe ou suppression du compte
  révoquent toutes les sessions.
- **CSRF** : en-tête `X-CSRF-Token` obligatoire sur toute écriture authentifiée (valeur dérivée de la
  session par HMAC, renvoyée par `GET /me`), plus refus des requêtes venant d'une autre origine.
- **Mots de passe** : Argon2id, 12 caractères minimum, refus des mots de passe courants ou contenant
  le nom ou l'e-mail. Verrouillage de 15 minutes après 10 échecs sur un compte.
- **Énumération des comptes** : réponses identiques pour un e-mail inconnu et un mauvais mot de passe,
  et pour « mot de passe oublié ».
- **Limites de débit** : en mémoire du processus (suffisant pour une instance ; à partager avant
  d'en lancer plusieurs).

Les e-mails partent après la validation de la transaction, en tâche de fond. La file procrastinate
(jalon J2) les rendra persistants et rejouables.
