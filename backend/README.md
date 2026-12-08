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
| E-mails : Resend en recette et en production, Mailpit en local (texte et HTML) | Fait |
| Catalogue en lecture (`GET /courses`, `GET /courses/{idOrSlug}`), cours de démonstration de la maquette | Fait |
| Client TypeScript généré et branchement du front (`npm run dev:api`) | Fait |
| Infrastructure et déploiement : Terraform et Ansible dans [`infra/`](../infra/README.md) | Écrit, environnements à créer |

## Démarrer avec Docker

```bash
docker compose up          # depuis la racine du dépôt
```

- API et documentation interactive : http://localhost:8000/api/v1/docs
- E-mails envoyés (vérification, mot de passe oublié) : http://localhost:8025
- Front branché sur cette API : `npm run dev:api` à la racine (http://localhost:8080).
- Données de démonstration : le catalogue de la maquette (10 cours et leurs 7 formateurs) et les
  comptes `marie.dupont@example.com` (apprenante), `jean.martin@example.com` (formateur),
  `camille.laurent@example.com` (administratrice). Leur mot de passe est celui de la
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
    catalog/       contenu des cours, catalogue en lecture
  scripts/
    seed.py             données de démonstration (comptes et catalogue)
    demo_catalog.json   catalogue exporté de la maquette (`npx tsx scripts/export-demo-catalog.ts`)
    export_openapi.py   contrat OpenAPI pour le front (`npm run api:generate`)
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

## E-mails

| Environnement | Transport | Réglages |
| --- | --- | --- |
| Développement, tests de bout en bout | SMTP vers Mailpit (http://localhost:8025) | `LH_MAIL_PROVIDER=smtp` (défaut) |
| Recette, production | API Resend | `LH_MAIL_PROVIDER=resend`, `LH_RESEND_API_KEY`, `LH_MAIL_FROM` (adresse d'un domaine vérifié dans Resend), `LH_MAIL_REPLY_TO` facultatif |

- Chaque e-mail part en texte et en HTML, avec une catégorie (`verify_email`, `password_reset`,
  `password_changed`) visible dans le tableau de bord Resend.
- Une clé d'idempotence par e-mail : une nouvelle tentative ne crée jamais de doublon. Trois essais
  sur erreur réseau, 429 ou 5xx ; un refus définitif (domaine non vérifié, clé invalide) est
  journalisé sans nouvel essai. Un échec d'envoi ne fait jamais échouer la requête.
- Mise en place : vérifier le domaine d'envoi dans Resend (enregistrements SPF, DKIM et DMARC), de
  préférence en région `eu-west-1` (envoi depuis l'Irlande). Resend conserve ses données aux
  États-Unis : l'inscrire au registre des traitements avec ses clauses contractuelles types.
- Les e-mails partent après la validation de la transaction, en tâche de fond. La file
  procrastinate (jalon J2) les rendra persistants et rejouables.
