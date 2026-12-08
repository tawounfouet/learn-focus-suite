# LearnHub — Stack technique v1

> Version du 8 décembre 2026. Document de référence : *LearnHub — Backend : architecture et spécifications v1* (décisions D1 à D14). Feuille de route : [`ROADMAP.md`](./ROADMAP.md). Modèle de données : [`DATA_MODEL.md`](./DATA_MODEL.md). API : [`API.md`](./API.md).

Légende du statut :
- **Validé** : choix confirmé par le porteur du projet.
- **Proposé** : choix retenu par défaut dans le document d'architecture ; il reste modifiable jusqu'au démarrage du jalon J1 (Socle technique).

## Vue d'ensemble

```mermaid
flowchart LR
    SPA["SPA React<br/>(Vite, TypeScript)"] -->|HTTPS, cookie de session| API
    SPA -->|lecteur intégré| YT["YouTube<br/>chaîne LearnHub"]
    SPA -->|URL pré-signées| R2["Cloudflare R2<br/>vidéos, images, PDF"]
    subgraph Hetzner["Hetzner Cloud (Allemagne)"]
        API["API FastAPI<br/>monolithe modulaire"]
        W["Worker<br/>procrastinate"]
        PG[("PostgreSQL 16")]
        API --> PG
        W --> PG
    end
    API -->|URL pré-signées| R2
    API <-->|Checkout, webhooks| ST["Stripe<br/>Checkout + Tax"]
    API <-.->|v1.1 : jetons DRM| BN["Bunny Stream<br/>DRM"]
    PG -->|pgBackRest| BK["Hetzner Object Storage<br/>Helsinki"]
```

## Backend

| Composant | Choix | Statut | Rôle |
| --- | --- | --- | --- |
| Langage | Python 3.12 | Validé | Langage du backend |
| Framework web | FastAPI | Validé | API REST, injection de dépendances, OpenAPI natif |
| Validation | Pydantic v2 | Proposé | Schémas d'entrée et de sortie, réglages (`pydantic-settings`) |
| Accès aux données | SQLAlchemy 2 (async) avec `asyncpg` | Proposé | Modèles et requêtes |
| Migrations | Alembic | Proposé | Évolutions du schéma, compatibles avec la version précédente du code |
| Style d'API | REST JSON, OpenAPI 3.1 | Proposé | Contrat unique entre le front et l'API |
| Architecture | Monolithe modulaire, 9 modules | Proposé | Un seul déploiement ; couches `router` → `service` → `repository` |
| Tâches de fond | procrastinate (file dans PostgreSQL) | Proposé | E-mails, PDF de certificat, notifications ; pas de Redis |
| Authentification | Sessions serveur en base, cookie `HttpOnly` `SameSite=Lax`, CSRF | Proposé | Suspension d'un compte effective immédiatement |
| Mots de passe | Argon2id (`argon2-cffi`) | Proposé | Hachage recommandé par l'OWASP |
| Anti-robots | Friendly Captcha | Proposé | Protection de l'inscription publique, sans traceur |
| Génération PDF | WeasyPrint | Proposé | Certificats générés par le worker |
| E-mails | Resend (API HTTP) en recette et en production, Mailpit (SMTP) en local | Validé | Vérification d'e-mail, mot de passe, notifications ; domaine d'envoi en région `eu-west-1` |
| Identifiants | UUID v7, `slug` lisible pour les cours | Proposé | Tri chronologique, URL lisibles |

## Base de données

| Environnement | Hébergement | Statut | Détails |
| --- | --- | --- | --- |
| Développement | Conteneur Docker `postgres:16` | Validé | Lancé par Docker Compose, données de démonstration |
| Recette | Neon, PostgreSQL 16 | Validé | Une branche de base par pull request ; worker et migrations en connexion directe (pas de `LISTEN`/`NOTIFY` sur le pool) |
| Production | PostgreSQL 16 auto-géré sur un VPS Hetzner | Validé | Réseau privé, sauvegardes continues pgBackRest vers Hetzner Object Storage (Helsinki), restauration testée chaque mois |

Même version majeure (16) dans tous les environnements.

## Fichiers et vidéos

| Usage | Choix | Statut | Détails |
| --- | --- | --- | --- |
| Vidéos publiques, sans compte | YouTube, chaîne LearnHub | Validé | Lecteur `youtube-nocookie.com` chargé au clic ; seule l'équipe LearnHub publie |
| Vidéos réservées aux inscrits | Cloudflare R2 | Validé | Fichiers MP4 (H.264), lecture par URL pré-signée de 2 h |
| Images et PDF | Cloudflare R2 | Proposé | Dépôt direct depuis le navigateur par URL pré-signée |
| Vidéos protégées (quelques-unes) | Bunny Stream, MediaCage Enterprise DRM (Widevine, FairPlay) | Proposé, en v1.1 | Environ 99 $ par mois plus les licences ; Mux en alternative |
| Stockage S3 en local et en CI | MinIO | Proposé | Même API que R2 |

## Paiement

| Composant | Choix | Statut | Détails |
| --- | --- | --- | --- |
| Encaissement | Stripe Checkout | Validé | Aucune donnée de carte côté serveur |
| Taxes | Stripe Tax, prix saisis TTC | Validé | TVA du pays de l'acheteur |
| Formateurs | Pas de reversement automatique en v1 | Proposé | Virement mensuel manuel ; Stripe Connect après la v1 |

## Hébergement et déploiement

| Composant | Choix | Statut | Détails |
| --- | --- | --- | --- |
| Hébergeur | Hetzner Cloud, Allemagne | Validé | VPS pour l'API, le worker et PostgreSQL |
| Conteneurs | Docker | Proposé | Une image par version, étiquetée par SHA |
| Déploiement | Kamal | Proposé | Déploiement sans orchestrateur ; secrets chiffrés |
| CI/CD | GitHub Actions | Proposé | Lint, types, tests, contrat d'API ; recette à chaque fusion, production sur étiquette |
| Sauvegardes | pgBackRest vers Hetzner Object Storage (Helsinki) | Proposé | Archivage continu, rétention 30 jours |
| Réseau | Pare-feu Hetzner, réseau privé | Proposé | Seuls les ports 80 et 443 sont publics |

## Supervision

| Composant | Choix | Statut |
| --- | --- | --- |
| Erreurs | Sentry | Proposé |
| Traces | OpenTelemetry | Proposé |
| Journaux | JSON structuré, un `request_id` par requête, rétention 90 jours | Proposé |
| Alertes | Erreurs 5xx, file de tâches, disque de la base, échec de sauvegarde | Proposé |

## Qualité et tests

| Outil | Usage | Statut |
| --- | --- | --- |
| `ruff` | Lint et formatage Python | Proposé |
| `mypy --strict` | Typage statique | Proposé |
| `pytest` | Tests unitaires et d'API, couverture d'au moins 85 % des services | Proposé |
| `oasdiff` | Détection des changements incompatibles de l'API | Proposé |
| Playwright | Les 88 tests de bout en bout de la maquette, rejoués contre l'API | Proposé |
| k6 | Tests de charge avant chaque mise en production | Proposé |
| `pip-audit`, `npm audit` | Vulnérabilités des dépendances | Proposé |

## Front (existant)

| Composant | Choix |
| --- | --- |
| Base | React 18, Vite 6, TypeScript strict |
| Interface | Tailwind 3, shadcn/ui (Radix) |
| Données | TanStack React Query 5, client TypeScript généré depuis `openapi.json` |
| Routage | React Router 7 |
| Formulaires | react-hook-form, zod |
| Graphiques | Recharts |
| Tests | Vitest, Playwright, axe-core |

La couche `src/data/api.ts` garde ses signatures : une variable `VITE_API=mock|http` choisit entre la maquette locale (mode démonstration) et l'API réelle.

## Remplaçables sans impact majeur

Ces choix « Proposé » peuvent changer sans remettre en cause l'architecture :

| Choix actuel | Alternative |
| --- | --- |
| procrastinate | Celery avec Redis |
| Kamal | Docker Compose et un script de déploiement |
| Friendly Captcha | Cloudflare Turnstile |
| WeasyPrint | ReportLab |
| Bunny Stream | Mux |
