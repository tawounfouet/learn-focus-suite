# LearnHub — Plan de mise en œuvre de l'infrastructure

> Version du 8 décembre 2026. Met en œuvre [`INFRA.md`](./INFRA.md) (spécifications) et les [ADR 0002 à 0010](./adr/README.md). Les décisions D1 à D7 sont validées. Chaque étape est cochée ici quand elle est terminée.

## Vue d'ensemble

| Phase | Étapes | But | Dépend de |
| --- | --- | --- | --- |
| 0. Préalables | — | Comptes, jetons, domaine | — |
| A. Développement local | 1 | Lancer toute l'application sans Docker | — |
| B. Socle portable | 2, 6 | Code Terraform par fournisseur, Ansible indépendant du fournisseur | — |
| C. Deux fournisseurs | 3, 5, 7, 8 | Azure, couche edge, bascule, CI ; **première bascule répétée** | B |
| D. Trois fournisseurs de plus | 4 | AWS, GCP, DigitalOcean (test de fumée) | B, C |
| E. Aperçus de PR | 9 | Environnement `preview` sur Vercel et Neon | A |
| F. Variantes d'exécution | 10 | Mode `systemd`, proxy Nginx, test hebdomadaire | B |
| G. Documentation | 11 | `STACK.md`, `ROADMAP.md`, `infra/README.md` à jour | Au fil de l'eau, clôture en fin |

Ordre de réalisation : A → B → C → E → D → F → G. Les phases A et E ne dépendent pas des fournisseurs de VM et peuvent avancer en parallèle de B et C.

**Ce qui se vérifie où.** Le bac à sable de développement valide le code Terraform de Hetzner, Cloudflare et Neon, Ansible et les scripts locaux. Les fournisseurs Terraform Azure, AWS, GCP, DigitalOcean et Vercel ne s'y téléchargent pas : leur code est validé par la CI GitHub (`tofu validate`), puis par un `apply` réel sur un environnement temporaire.

**Découpage en pull requests.** Une PR par phase (deux pour la phase C), pour garder des revues lisibles. La PR #2 (socle backend, première version de l'infrastructure, spécifications) est fusionnée avant la phase B.

## Phase 0 — Préalables (actions du porteur du projet)

| # | Action | Nécessaire pour |
| --- | --- | --- |
| 0.1 | Choisir et enregistrer le domaine, le placer dans une zone Cloudflare | C, E |
| 0.2 | Cloudflare : compte, compartiment d'état `learnhub-tfstate` (juridiction UE), jeton API (DNS, R2) | B, C |
| 0.3 | Hetzner : un projet par environnement, jeton API | B, C |
| 0.4 | Azure : abonnement, identité fédérée pour GitHub (OIDC) | C |
| 0.5 | Neon : clé API | C, E |
| 0.6 | Resend : domaine d'envoi vérifié (enregistrements DNS) | C, E |
| 0.7 | Paire de clés SSH de déploiement | B, C |
| 0.8 | GitHub : environnements `staging`, `production` (relecteurs obligatoires), `preview` | C, E |
| 0.9 | Vercel : équipe sur l'offre Pro, jeton | E |
| 0.10 | AWS, GCP, DigitalOcean : comptes, OIDC (AWS, GCP) ou jeton (DigitalOcean) | D |
| 0.11 | GitGuardian : marquer comme faux positifs les alertes de l'ancien commit `d43ba7d` (PR #2) | Fusion de la PR #2 |

## Phase A — Développement local

### Étape 1 — Mode local natif

- **Objectif** : lancer l'API, le front et Mailpit sans Docker, avec PostgreSQL 16 installé sur le poste ([INFRA.md, 3.1](./INFRA.md), ADR 0007).
- **Livrables**
  - `Makefile` à la racine : `make dev`, `make dev-docker`, `make db-native` ;
  - `scripts/setup-native-db.sh` : crée le rôle `learnhub` et les bases `learnhub` et `learnhub_test` (idempotent) ;
  - `scripts/dev-native.sh` : vérifie les prérequis, applique les migrations, lance Mailpit, l'API et le front avec des journaux préfixés ; Ctrl-C arrête tout ;
  - section « Local natif » du README du backend (prérequis macOS, Linux, Windows) ;
  - `scripts/smoke-dev-native.sh` : test de fumée (inscription, e-mail reçu dans Mailpit, connexion, catalogue) ;
  - workflow `dev-native.yml` : la procédure complète sur Ubuntu et macOS, à chaque modification des scripts et chaque semaine.
- **Fini quand** : sur un poste neuf, `make db-native && make dev` donne une application fonctionnelle (inscription, e-mail dans Mailpit, connexion) ; le workflow passe sur Ubuntu et macOS.
- **Taille** : S.

## Phase B — Socle portable

### Étape 2 — Réorganiser Terraform par fournisseur

- **Objectif** : passer de `modules/hetzner` + `envs/<env>` à `modules/compute-<fournisseur>` + `stacks/<env>/<racine>` ([INFRA.md, 5 et 6](./INFRA.md)).
- **Tâches**
  - extraire `modules/compute-hetzner` du module actuel, avec les entrées et sorties du contrat (tailles `small` / `medium`, `db_data_device`, `bootstrap_user`, `ansible_inventory`) ;
  - module `edge` (DNS, R2) à partir de l'actuel `modules/cloudflare` ;
  - racines `stacks/staging/hetzner`, `stacks/production/hetzner` ; état dans R2 sous `<env>/hetzner/terraform.tfstate` ;
  - test du contrat : un script compare les clés des inventaires produits par chaque module ;
  - `Makefile` d'infra : paramètre `PROVIDER=`.
- **Fini quand** : `tofu validate` passe sur toutes les racines ; le contrat est vérifié par la CI.
- **Taille** : M.

### Étape 6 — Ansible indépendant du fournisseur

- **Objectif** : aucune mention d'un fournisseur dans `infra/ansible/roles` ([INFRA.md, 7](./INFRA.md)).
- **Tâches**
  - `pg_volume_id` remplacé par `pg_data_device` (chemin fourni par l'inventaire) ;
  - `bootstrap.yml` se connecte avec `bootstrap_user` et passe root par sudo ; `common` désactive l'administrateur initial s'il n'est pas `root` ;
  - pgBackRest : `repo1-path=/pgbackrest/<env>/<fournisseur>` ;
  - mode maintenance : variable `app_maintenance` (page 503 sauf `/api/v1/health`) ;
  - inventaires `inventories/<env>/hosts.<fournisseur>.yml`.
- **Fini quand** : `ansible-lint` (profil *production*) passe ; une recherche de « hetzner », « azure », etc. dans `roles/` ne trouve rien.
- **Taille** : S.

## Phase C — Deux fournisseurs et première bascule

### Étape 3 — Module Azure

- **Livrables** : `modules/compute-azure` (groupe de ressources, VNet et sous-réseau, groupe de sécurité réseau, IP publiques statiques, VM `Standard_B2als_v2` / `Standard_B4als_v2`, disque de données au LUN 0, utilisateur `lhadmin`), racines `stacks/<env>/azure`, authentification OIDC en CI.
- **Point à confirmer au premier `apply`** : le chemin du disque par LUN sur l'image Ubuntu 24.04.
- **Fini quand** : une recette temporaire est créée chez Azure, `site.yml` passe, l'application répond.
- **Taille** : M.

### Étape 5 — Racines `edge`

- **Livrables** : `stacks/<env>/edge` (DNS, R2, projet Neon de recette) ; variable `active_provider` ; adresses lues dans l'état des racines fournisseurs (`terraform_remote_state`).
- **Fini quand** : changer `active_provider` puis `apply` fait pointer le domaine vers l'autre fournisseur.
- **Taille** : S.

### Étape 7 — Playbook `migrate.yml`

- **Objectif** : automatiser les étapes 3 à 6 de la procédure de bascule ([INFRA.md, 8](./INFRA.md)).
- **Tâches** : racines `stacks/rehearsal/<fournisseur>` (topologie de production, données de démonstration) ; restauration de répétition et contrôles (santé, compte de test, comptage des lignes) ; maintenance sur la source, `pg_switch_wal()` et vérification de l'archivage ; restauration finale, promotion, strophe pgBackRest de la cible ; déploiement de la même version ; procédure pas à pas dans `infra/README.md`.
- **Fini quand** : l'environnement temporaire `rehearsal` (topologie de production, [INFRA.md, 8](./INFRA.md)) est migré de Hetzner vers Azure puis ramené chez Hetzner, sans perte de données, en moins de 30 minutes d'interruption chacune (critère 3 de `INFRA.md`). **C'est aussi le premier test de restauration** exigé par la feuille de route.
- **Taille** : L.

### Étape 8 — Workflows *Infra* et *Déploiement*

- **Tâches** : *Infra* avec trois choix (environnement, racine, action) et `validate` de toutes les racines ; *Déploiement* sur le fournisseur désigné par la variable `ACTIVE_PROVIDER` de l'environnement GitHub.
- **Fini quand** : une fusion sur `main` déploie la recette chez le fournisseur actif ; une étiquette `v*` déploie la production après approbation.
- **Taille** : S.

## Phase E — Aperçus de pull request

### Étape 9 — Environnement `preview`

- **Objectif** : un aperçu Vercel par PR, avec sa branche Neon ([INFRA.md, 3.2](./INFRA.md), ADR 0006).
- **Tâches**
  - code : valeur `preview` de `LH_ENVIRONMENT` ; origines Vercel acceptées ; réglage `LH_DATABASE_POOL=null` et cache des requêtes préparées désactivé ; réglage `LH_MAIL_REDIRECT_TO` ; point d'entrée Python pour Vercel ; tests ;
  - interface `tasks.enqueue` avec le mode `inline` (prête pour procrastinate, ADR 0008) ;
  - Terraform : racine `stacks/preview/vercel` (projet Vercel, variables sensibles, projet Neon `learnhub-preview`) ;
  - workflow `preview.yml` : branche Neon, migrations, `vercel deploy --prebuilt`, commentaire sur la PR ; nettoyage à la fermeture.
- **Fini quand** : une PR de test a son aperçu en moins de 10 minutes (inscription, e-mail redirigé, connexion, catalogue) et sa fermeture supprime la branche Neon.
- **Taille** : M.

## Phase D — Trois fournisseurs de plus

### Étape 4 — AWS, GCP, DigitalOcean

- **Livrables** : `modules/compute-aws`, `compute-gcp`, `compute-digitalocean` et leurs racines, selon le tableau de correspondance de `INFRA.md` (section 6) ; OIDC pour AWS et GCP.
- **Fini quand** : pour chacun, un environnement temporaire est créé, `site.yml` passe, une sauvegarde de `rehearsal` y est restaurée, les contrôles de santé passent, puis tout est détruit (critère 4 de `INFRA.md`).
- **Taille** : L (trois modules).

## Phase F — Variantes d'exécution

### Étape 10 — Mode `systemd`, proxy Nginx, test hebdomadaire

- **Tâches**
  - rôle `app` : `tasks/docker.yml` et `tasks/systemd.yml` (variable `app_runtime`) ; unités `learnhub-api` et `learnhub-worker` durcies ; dossiers de version et lien `current` ([ADR 0009](./adr/0009-deploiement-systemd-sans-docker-en-option.md)) ;
  - `templates/nginx.conf.j2` (variable `app_proxy`), paquets nginx.org et module ACME ; liste des six points d'équivalence avec Caddy ([ADR 0010](./adr/0010-nginx-en-option-traefik-ecarte.md)) ;
  - workflow *Variantes* : VM temporaire, déploiement des trois combinaisons optionnelles, contrôles, destruction.
- **Fini quand** : les quatre combinaisons passent le test de fumée.
- **Taille** : M.

## Phase G — Documentation

### Étape 11 — Mise à jour des documents

- `STACK.md` : section Hébergement (multi-fournisseur, variantes), environnements.
- `ROADMAP.md` : cases du jalon J1 cochées au fur et à mesure.
- `infra/README.md` : réécrit pour la nouvelle organisation (bootstrap par fournisseur, bascule, aperçus, variantes).
- Nouvel ADR à chaque décision qui s'écarte de la spécification.

## Lien avec la feuille de route

Le critère de sortie du jalon J1 (« restauration de sauvegarde réussie ») est rempli à l'étape 7. La création effective de la production (VM, DNS, coffre, premier déploiement) se fait après la phase C, avec Hetzner comme fournisseur actif (D1).

## Risques

| Risque | Parade |
| --- | --- |
| Un fournisseur change ses gammes de VM ou ses chemins de disque | Valeurs par défaut vérifiées au premier `apply` ; tailles abstraites dans le contrat |
| Une option (fournisseur, variante) se dégrade sans que personne ne le voie | Tests de fumée planifiés ; retrait de l'option si elle reste inutilisée deux trimestres |
| Perte de la phrase de chiffrement des sauvegardes | Conservée dans le coffre et hors des serveurs ; vérifiée à chaque restauration |
| Coûts oubliés d'environnements temporaires | Les workflows de test détruisent toujours leurs ressources (étape finale `always`) ; étiquette `ephemeral=true` |
| procrastinate n'est plus maintenu | Interface `tasks.enqueue` (ADR 0008) |

## Suivi

| Étape | Statut |
| --- | --- |
| 1. Mode local natif | Fait (workflow « Local natif » vert sur Ubuntu et macOS) |
| 2. Terraform par fournisseur | Fait (Hetzner ; tests de contrat avec fournisseur simulé) |
| 3. Module Azure | Code écrit, validé en CI (tests de contrat, fournisseur simulé) ; premier `apply` réel à faire (chemin du disque à confirmer) |
| 4. AWS, GCP, DigitalOcean | Code écrit, validé en CI (tests de contrat, fournisseurs simulés) ; tests de fumée réels à faire |
| 5. Racines `edge` | Fait pour Hetzner ; bascule entre fournisseurs vérifiée à l'étape 7 |
| 6. Ansible indépendant du fournisseur | Fait (vérifié par lint et CI ; premier passage réel à la création des environnements) |
| 7. `migrate.yml` et première bascule | Playbook écrit (phases rehearse, cutover, finalize, abort ; procédure dans `infra/README.md`) ; première répétition réelle sur `rehearsal` à faire |
| 8. Workflows *Infra* et *Déploiement* | Fait : racines `hetzner`, `azure`, `edge`, OIDC Azure, `destroy` de `rehearsal`, `ACTIVE_PROVIDER` |
| 9. Environnement `preview` | Code écrit : `LH_ENVIRONMENT=preview`, origines Vercel, `LH_DATABASE_POOL=null`, `LH_MAIL_REDIRECT_TO`, interface `tasks` (modes `background` et `inline`), point d'entrée `api/index.py`, racine `stacks/preview/vercel`, workflow *Aperçu* ; tests de l'API verts ; premier aperçu réel à faire (projet Vercel Pro, `PREVIEW_ENABLED`) |
| 10. Variantes d'exécution | Code écrit : rôle `app` (moteurs `docker`/`systemd`, proxys `caddy`/`nginx`, fichier `VERSION`), `migrate.yml` adapté, rendu des gabarits vérifié en CI, workflow *Variantes* hebdomadaire ; premier passage réel du workflow à faire |
| 11. Documentation | Fait : `STACK.md`, `ROADMAP.md`, `INFRA.md`, `infra/README.md` à jour (multi-fournisseurs, variantes, environnements) |
