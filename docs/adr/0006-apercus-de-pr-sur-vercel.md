# 0006. Aperçus de pull request (`preview`) sur Vercel, recette sur VM

- **Statut** : Accepté (offre Vercel Pro et projet Neon séparé : décisions D6 et D7 de `INFRA.md`, validées)
- **Date** : 2026-12-08
- **Liens** : [`INFRA.md`](../INFRA.md), section 3.2 ; ADR 0003

## Contexte

Le porteur du projet souhaite utiliser Vercel pour le backend FastAPI et le front React. Vercel exécute FastAPI sans configuration, sous forme de fonctions, et crée un déploiement par branche. Mais une recette sur Vercel ne testerait pas ce qui part en production (Caddy, Docker, Ansible, PostgreSQL sur VM), ni la répétition des bascules entre fournisseurs. La feuille de route prévoit aussi une base par pull request.

## Décision

- Nouvel environnement **`preview`** : un aperçu par pull request sur Vercel, front et API dans le même déploiement (même origine), une **branche Neon par PR** (`preview/pr-<numéro>`) dans un projet Neon `learnhub-preview`, distinct de la recette.
- GitHub Actions déploie (déploiements Git de Vercel désactivés) : migrations sur la branche Neon, puis `vercel deploy --prebuilt`, commentaire sur la PR ; tout est supprimé à la fermeture de la PR.
- La **recette (`staging`) reste sur VM**, identique à la production. Vercel n'est utilisé ni pour la recette ni pour la production.
- Terraform : racine `infra/terraform/stacks/preview/vercel/`. Pas de dossier `infra/vercel` (ni serveur ni configuration système).

## Conséquences

- Chaque PR s'essaie de bout en bout avant revue, sans toucher à la recette.
- Petites adaptations du code, sans effet ailleurs : valeur `preview` de `LH_ENVIRONMENT`, origines Vercel acceptées, pas de pool de connexions côté API, e-mails redirigés vers une boîte de test, tâches de fond exécutées dans la requête.
- Exception assumée au principe « VM gérées par nous » (ADR 0003), limitée à un environnement éphémère.
- Coût : offre Vercel Pro (usage commercial), environ 20 $ par développeur et par mois.

## Options écartées

- **Recette sur Vercel** : ne teste pas la pile de production.
- **Aperçus sur des VM éphémères** : fidèles à la production, mais lents à créer (plusieurs minutes) et plus coûteux par PR.
- **Nommer cet environnement `dev`** : confusion avec le développement local ; `preview` est le terme de Vercel.

## Réviser cette décision si…

Les écarts entre `preview` et la production font passer des anomalies jusqu'en recette, ou si le coût Vercel dépasse celui de VM éphémères.
