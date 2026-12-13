# Test de charge (k6)

**Objectifs du jalon J5** : p95 sous **300 ms** en lecture et sous **500 ms** en écriture, moins de **1 %** d'erreurs, avec un seul processus uvicorn, comme en production.

## Scénarios

Script : `loadtest/k6/learnhub.js`. Trois scénarios à débit constant tournent en parallèle, 3 minutes chacun :

| Scénario | Débit par défaut | Requêtes |
| --- | --- | --- |
| Lecture (`kind:read`) | 40 par seconde | Catalogue, recherche, fiche de cours, avis ; pour un apprenant connecté : profil, mes cours, tableau de bord, leçon, commentaires, notifications |
| Écriture (`kind:write`) | 8 par seconde | Leçon terminée ou décochée (60 %), dernière leçon (30 %), commentaire (10 %) |
| Connexion (`kind:auth`) | 1 par seconde | `POST /auth/login`. Argon2id est lent par conception : suivi à part, seuil d'une seconde |

Hypothèse de dimensionnement : 40 lectures par seconde correspondent à quelques centaines d'apprenants actifs en même temps, avec une requête toutes les 5 à 10 secondes chacun. On ajuste les débits (`READ_RATE`, `WRITE_RATE`, `LOGIN_RATE`, `DURATION`) quand l'audience réelle sera connue.

Les seuils k6 font échouer le run quand un objectif est manqué.

## Lancer

**En CI** : workflow « Charge » (`.github/workflows/load.yml`). Il se lance à la main (durée et débits réglables), chaque mardi, et sur une PR qui modifie le scénario. Le résumé s'affiche dans la page du run ; `summary.json` et le journal de l'API sont conservés 30 jours.

**En local**, sur une base jetable :

```sh
cd backend
export LH_RATE_LIMIT_ENABLED=false LH_LOADTEST_PASSWORD=$(openssl rand -hex 16)
uv run alembic upgrade head && uv run python -m app.scripts.seed
uv run python -m app.scripts.loadtest_users 20      # comptes k6-0 … k6-19@example.com, e-mail vérifié
uv run uvicorn app.main:app --port 8000 &
k6 run -e BASE_URL=http://localhost:8000 -e LOADTEST_PASSWORD=$LH_LOADTEST_PASSWORD ../loadtest/k6/learnhub.js
```

`app.scripts.loadtest_users` refuse de tourner en aperçu, en recette, en répétition et en production. Les commentaires créés par le test restent en base : jamais sur une base partagée.

## Constats

**Argon2id bloquait la boucle d'événements (corrigé).** Une vérification de mot de passe prend environ 120 ms de calcul. Appelée directement dans une route asynchrone, elle immobilisait tout le processus : chaque connexion retardait d'autant toutes les requêtes en cours. Le hachage et la vérification passent désormais sur un fil du pool (argon2-cffi libère le GIL). Un test vérifie qu'ils ne tournent plus sur le fil principal.

**Back-office : dépendance manquante en production (corrigé).** Le premier run, avec les seules dépendances de production comme dans l'image Docker, a révélé que SQLAdmin a besoin d'`itsdangerous`, jusque-là présent uniquement via les outils de développement. L'API aurait refusé de démarrer dès l'activation du back-office en recette. La dépendance est désormais déclarée.

## Résultats

| Date | Contexte | Lecture p95 | Écriture p95 | Connexion p95 | Erreurs |
| --- | --- | --- | --- | --- | --- |
| 13 déc. 2026 | GitHub Actions (PostgreSQL 16 local), débits par défaut, 8 950 requêtes en 3 min | 13 ms | 21 ms | 107 ms | 0 % |

Large marge en CI : médiane de 7 ms, p99 de 86 ms toutes requêtes confondues. Un run à débits plus élevés (workflow lancé à la main) dira où se situe la limite d'un processus.

À refaire en recette, sur le VPS et la base Neon réels, avant la mise en production : la latence réseau vers la base y pèsera davantage qu'en CI.
