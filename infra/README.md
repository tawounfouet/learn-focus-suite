# LearnHub — Infrastructure (IaC)

Toute l'infrastructure est décrite dans ce dossier :

| Outil | Rôle |
| --- | --- |
| **Terraform** (`terraform/`, compatible OpenTofu ≥ 1.10) | Crée les ressources : VPS, réseau privé, pare-feux et volume chez Hetzner ; DNS et compartiments R2 chez Cloudflare ; projet Neon de la recette. |
| **Ansible** (`ansible/`) | Configure les serveurs (durcissement, Docker, PostgreSQL, pgBackRest) et déploie chaque version (API, front, migrations), avec retour arrière automatique. |
| **GitHub Actions** (`.github/workflows/infra.yml`, `deploy.yml`) | Contrôle le code d'infrastructure, lance `plan` / `apply` à la demande, déploie la recette à chaque fusion sur `main` et la production sur étiquette `v*`. |

## Environnements

| | Recette (`staging`) | Production (`production`) |
| --- | --- | --- |
| Adresse | `recette.<domaine>` | `app.<domaine>` |
| VPS applicatif | CX23 (2 vCPU, 4 Go) : Caddy et API | CX23 : Caddy et API |
| Base | Neon, PostgreSQL 16, région Francfort | VPS CX33 (4 vCPU, 8 Go) dédié, PostgreSQL 16 sur un volume de 40 Go |
| Sauvegardes | Historique Neon (6 h) | pgBackRest chiffré vers R2 : complète le dimanche, différentielle les autres jours, archivage continu des WAL, 5 complètes conservées |
| Compartiments R2 (juridiction UE) | `learnhub-staging-media` | `learnhub-production-media`, `learnhub-production-backups` |
| Protection contre la suppression | Non | Serveurs et volume |

Sur chaque VPS applicatif, Caddy obtient les certificats TLS (Let's Encrypt), sert le front statique et transmet `/api/*` à l'API : front et API partagent la même origine, sans CORS. L'API ne publie aucun port. En production, l'API joint PostgreSQL par le réseau privé Hetzner ; le port 5432 n'est ouvert ni au pare-feu Hetzner ni à ufw hors du sous-réseau privé.

## Arborescence

```text
infra/
├── Makefile                      raccourcis (make help)
├── terraform/
│   ├── modules/hetzner/          réseau, pare-feux, VPS, volume PostgreSQL
│   ├── modules/cloudflare/       DNS, compartiments R2
│   └── envs/{staging,production}/
│       ├── *.tf
│       ├── terraform.tfvars.example
│       └── backend.hcl.example   état Terraform dans R2
└── ansible/
    ├── playbooks/
    │   ├── bootstrap.yml         premier passage, en root
    │   ├── site.yml              configuration complète (idempotente)
    │   └── deploy.yml            déploiement d'une version
    ├── roles/{common,docker,postgres,app}/
    └── inventories/{staging,production}/
        ├── hosts.yml             généré par Terraform (make inventory)
        ├── group_vars/
        └── vault.example.yml     modèle du coffre chiffré
```

## Première mise en place

### 1. Comptes et jetons

| Service | Ce qu'il faut créer |
| --- | --- |
| Hetzner Cloud | Un projet par environnement (conseillé) et un jeton API en lecture-écriture dans chacun. |
| Cloudflare | Le domaine dans une zone Cloudflare. Un jeton API avec les droits *Zone › DNS › Edit* (sur la zone) et *Account › Workers R2 Storage › Edit*. |
| Cloudflare R2 | Le compartiment d'état `learnhub-tfstate`, créé à la main en juridiction UE, et un jeton R2 *Object Read & Write* limité à ce compartiment (identifiant et secret S3). |
| Neon | Une clé API (recette uniquement). |
| SSH | Une paire de clés dédiée au déploiement : `ssh-keygen -t ed25519 -f learnhub-deploy -C deploy@learnhub`. |

### 2. Créer les ressources (Terraform)

```bash
cd infra
cp terraform/envs/staging/terraform.tfvars.example terraform/envs/staging/terraform.tfvars
cp terraform/envs/staging/backend.hcl.example terraform/envs/staging/backend.hcl
# renseigner les deux fichiers (ignorés par Git), puis :
export HCLOUD_TOKEN=… CLOUDFLARE_API_TOKEN=… NEON_API_KEY=…
export AWS_ACCESS_KEY_ID=… AWS_SECRET_ACCESS_KEY=…   # jeton R2 du compartiment d'état
make init ENV=staging
make plan ENV=staging
make apply ENV=staging
make inventory ENV=staging   # écrit ansible/inventories/staging/hosts.yml, à committer
```

Avec Terraform plutôt qu'OpenTofu : ajouter `TF=terraform` à chaque commande.

### 3. Secrets de l'application (coffre Ansible)

```bash
cd infra/ansible
make -C .. galaxy
ansible-vault create inventories/staging/group_vars/all/vault.yml   # clés : voir vault.example.yml
```

Le coffre est committé **chiffré** ; la CI refuse un coffre en clair. Pour la recette, la chaîne de connexion vient de `tofu -chdir=../terraform/envs/staging output -raw database_url`.

En production, il faut aussi un jeton R2 *Object Read & Write* limité au compartiment `learnhub-production-backups` (pour pgBackRest) et une phrase de chiffrement des sauvegardes, **à conserver hors du serveur** : sans elle, aucune restauration n'est possible.

### 4. Configurer les serveurs (Ansible)

```bash
export ANSIBLE_VAULT_PASSWORD_FILE=~/.learnhub-vault-staging
make bootstrap ENV=staging   # une seule fois : crée l'utilisateur deploy, ferme SSH à root
make site ENV=staging        # système, Docker, PostgreSQL (production), application
```

### 5. Activer le déploiement continu

Dans GitHub, *Settings › Environments*, créer `staging` et `production` (avec relecteurs obligatoires pour `production`) :

| Type | Nom | Valeur |
| --- | --- | --- |
| Secret | `DEPLOY_SSH_KEY` | Clé privée de déploiement |
| Secret | `ANSIBLE_VAULT_PASSWORD` | Mot de passe du coffre de l'environnement |
| Secret | `HCLOUD_TOKEN`, `CLOUDFLARE_API_TOKEN`, `NEON_API_KEY` (recette) | Jetons des fournisseurs (workflow Infra) |
| Secret | `TF_STATE_ACCESS_KEY_ID`, `TF_STATE_SECRET_ACCESS_KEY` | Jeton R2 du compartiment d'état |
| Variable | `DOMAIN`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_ZONE_ID`, `DEPLOY_SSH_PUBLIC_KEY` | Valeurs de `terraform.tfvars` |
| Variable | `SSH_ALLOWED_CIDRS` (facultatif) | Ex. `["203.0.113.10/32"]` |

Si le paquet GHCR de l'image est privé, ajouter au coffre `vault_registry_username` et `vault_registry_token` (jeton `read:packages`).

## Déployer

- **Recette** : automatique après chaque CI verte sur `main`.
- **Production** : `git tag v1.0.0 && git push origin v1.0.0`, puis approbation dans GitHub.
- **À la main** : workflow *Déploiement* (bouton *Run workflow*), ou `make deploy ENV=staging VERSION=<sha> FRONT=front.tar.gz`.

Une version est l'image `ghcr.io/tawounfouet/learn-focus-suite-api:<sha>` et l'archive du front construite avec `npm run build:api`. Le playbook télécharge l'image, applique les migrations (`alembic upgrade head`), redémarre l'API, publie le front, puis contrôle `https://<domaine>/api/v1/health` et la page d'accueil. En cas d'échec, l'image et le front précédents sont remis en service.

Les migrations ne sont pas annulées par le retour arrière : chaque migration doit rester compatible avec la version précédente du code (ajouter d'abord, supprimer à la version suivante).

## Modifier l'infrastructure

Workflow *Infra* (bouton *Run workflow*) : `plan` affiche les changements, `apply` les applique après approbation de l'environnement. Si l'inventaire change (nouvelle adresse), lancer `make inventory ENV=…` et committer `hosts.yml`.

## Sauvegardes (production)

```bash
ssh deploy@<ip du VPS db>
sudo -u postgres pgbackrest --stanza=learnhub info            # sauvegardes disponibles
sudo systemctl start pgbackrest-full.service                  # sauvegarde complète immédiate
systemctl list-timers 'pgbackrest-*'                          # prochaines exécutions
```

Restauration (serveur arrêté) : `sudo systemctl stop postgresql`, vider `/var/lib/postgresql/16/main`, puis `sudo -u postgres pgbackrest --stanza=learnhub --delta restore` (ajouter `--type=time --target="AAAA-MM-JJ HH:MM:SS+00"` pour un point précis), et `sudo systemctl start postgresql`.

## Choix et limites

- **Caddy plutôt qu'un répartiteur de charge Hetzner** : un seul VPS applicatif en v1, donc pas de répartiteur (environ 6 € par mois économisés). Le jour où il y aura deux VPS applicatifs, ajouter `hcloud_load_balancer` au module `hetzner`.
- **Sauvegardes sur R2 (juridiction UE) plutôt que sur Hetzner Object Storage** : R2 se crée avec Terraform (Hetzner Object Storage n'a pas de ressource dans le fournisseur `hcloud`), les données restent dans l'UE, et les sauvegardes sont chez un autre fournisseur que la base. Elles sont chiffrées par pgBackRest avant l'envoi.
- **Proxy Cloudflare désactivé** : Caddy gère lui-même le TLS. Pour l'activer, `proxied = true` dans le module `cloudflare` et chiffrement SSL de la zone en *Full (strict)*.
- **Une branche Neon par pull request** : pas encore en place (à faire avec l'action `neondatabase/create-branch-action`).
- **Test de restauration mensuel** : à automatiser (playbook dédié) ; il se fait pour l'instant à la main avec les commandes ci-dessus.
- **Fichiers de verrouillage des fournisseurs** : après le premier `make init`, lancer `tofu providers lock -platform=linux_amd64 -platform=darwin_arm64` dans chaque environnement et committer `.terraform.lock.hcl`.
