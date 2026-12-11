# 0007. Développement local : deux modes, une seule valeur `development`

- **Statut** : Accepté
- **Date** : 2026-12-08
- **Liens** : [`INFRA.md`](../INFRA.md), section 3.1

## Contexte

Le développement local passe aujourd'hui par Docker Compose (PostgreSQL, Mailpit, API). Le porteur du projet veut aussi pouvoir tout lancer **sans Docker** : PostgreSQL installé sur le poste, `uv run` pour l'API, `npm run` pour le front. Faut-il un environnement distinct pour ce mode ?

## Décision

- Un seul environnement, **`development`**, avec deux modes : **local natif** et **local Docker**. Ils ne diffèrent que par le fichier `.env`.
- `LH_ENVIRONMENT` décrit le **comportement** de l'application (secrets exigés, cookies, e-mails), pas la façon de la lancer.
- Le mode natif a sa procédure (prérequis pour macOS, Linux et Windows, création des bases, Mailpit en binaire) et une commande `make dev` qui vérifie les prérequis, applique les migrations et lance Mailpit, l'API et le front ensemble.

## Conséquences

- Pas de nouvelle branche dans le code pour un comportement identique.
- Le mode natif doit rester vérifié (macOS et Ubuntu) : il peut se dégrader sans qu'on le voie, la CI utilisant des conteneurs.
- Les deux modes utilisent les mêmes ports : on lance l'un ou l'autre.

## Options écartées

- **Une valeur `local` distincte** : une valeur de plus à gérer partout où le code lit l'environnement, pour le même comportement.
- **Docker obligatoire** : écarte les postes où Docker est lourd ou interdit, et ralentit certains cycles (rechargement, débogueur).

## Réviser cette décision si…

Les deux modes doivent un jour se comporter différemment (par exemple un service disponible seulement en conteneur).
