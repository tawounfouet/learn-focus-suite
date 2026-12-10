# LearnHub — Infrastructure (IaC)

Toute l'infrastructure est décrite dans ce dossier. Spécifications : [`docs/INFRA.md`](../docs/INFRA.md) ; plan : [`docs/INFRA_PLAN.md`](../docs/INFRA_PLAN.md) ; raisons des choix : [ADR](../docs/adr/README.md).

| Outil | Rôle |
| --- | --- |
| **Terraform** (`terraform/`, compatible OpenTofu ≥ 1.10) | Crée les ressources. Un module de calcul par fournisseur, au **contrat commun** (mêmes entrées, même inventaire Ansible) ; une couche commune Cloudflare (`edge` : DNS, R2, et Neon pour la recette). |
| **Ansible** (`ansible/`) | Configure les VM (durcissement, Docker, PostgreSQL, pgBackRest) et déploie chaque version (API, front, migrations, retour arrière automatique). Aucun rôle ne mentionne un fournisseur. |
| **GitHub Actions** (`.github/workflows/infra.yml`, `deploy.yml`) | Contrôles et tests de contrat ; `plan` / `apply` / `destroy` à la demande ; déploiement de la recette à chaque fusion sur `main` et de la production sur étiquette `v*`. |

Fournisseurs de calcul : **Hetzner** et **Azure** (`francecentral`). AWS, GCP et DigitalOcean suivront le même contrat (étape 4 du plan).

## Environnements

| | Recette (`staging`) | Production (`production`) | Répétition (`rehearsal`) |
| --- | --- | --- | --- |
| Adresse | `recette.<domaine>` | `app.<domaine>` | `repetition.<domaine>` |
| VM applicative | `small` : Caddy et API | `small` | `small` |
| Base | Neon (racine `edge`) | VM PostgreSQL `medium`, disque de 40 Go | Comme la production |
| Sauvegardes | Historique Neon (6 h) | pgBackRest chiffré vers R2 | pgBackRest chiffré vers R2 |
| Durée de vie | Permanent | Permanent | Le temps d'une répétition de bascule, puis `destroy` |

Tailles abstraites (traduites par chaque module) : `small` = 2 vCPU, 4 Go ; `medium` = 4 vCPU, 8 Go. Chez Hetzner : CX23 et CX33 ; chez Azure : Standard_B2als_v2 et Standard_B4als_v2.

## Arborescence

```text
infra/
├── Makefile                          raccourcis (make help)
├── terraform/
│   ├── backend.hcl.example           état Terraform dans R2, partagé par toutes les racines
│   ├── modules/
│   │   ├── compute-hetzner/          contrat commun ; tests/contract.tftest.hcl
│   │   ├── compute-azure/            idem
│   │   ├── inventory/                inventaire Ansible du contrat (utilisé par chaque module de calcul)
│   │   └── edge/                     DNS Cloudflare, compartiments R2 ; tests/
│   ├── stacks/<env>/<racine>/        racines : staging, production, rehearsal × hetzner, azure, edge
│   └── tests/check_contract.py       entrées et sorties identiques pour tous les modules de calcul
└── ansible/
    ├── playbooks/
    │   ├── bootstrap.yml             premier passage, avec l'utilisateur initial du fournisseur
    │   ├── site.yml                  configuration complète (idempotente)
    │   └── deploy.yml                déploiement d'une version
    ├── roles/{common,docker,postgres,app}/
    └── inventories/<env>/
        ├── hosts.<fournisseur>.yml   VM (généré par Terraform)
        ├── group_vars/all/edge.yml   domaine, compartiments, fournisseur actif (généré par Terraform)
        ├── group_vars/all/main.yml   réglages de l'environnement
        ├── group_vars/all/vault.yml  secrets, chiffrés (ansible-vault)
        └── vault.example.yml         modèle du coffre
```

Chaque racine a son propre état (`<env>/<racine>/terraform.tfstate` dans R2). La racine `edge` lit les adresses de la racine du fournisseur désigné par `active_provider` et y fait pointer le domaine : **appliquer d'abord le fournisseur, puis `edge`**.

## Première mise en place

### 1. Comptes et jetons

| Service | Ce qu'il faut créer |
| --- | --- |
| Hetzner Cloud | Un projet par environnement (conseillé) et un jeton API en lecture-écriture dans chacun. |
| Cloudflare | Le domaine dans une zone Cloudflare. Un jeton API avec les droits *Zone › DNS › Edit* (sur la zone) et *Account › Workers R2 Storage › Edit*. |
| Cloudflare R2 | Le compartiment d'état `learnhub-tfstate`, créé à la main en juridiction UE, et un jeton R2 *Object Read & Write* limité à ce compartiment (identifiant et secret S3). |
| Neon | Une clé API (recette uniquement). |
| Azure | Un abonnement, et une identité pour Terraform (voir ci-dessous). |
| SSH | Une paire de clés dédiée au déploiement : `ssh-keygen -t ed25519 -f learnhub-deploy -C deploy@learnhub`. |

#### Identité Azure pour Terraform

En CI, Terraform se connecte à Azure par **OIDC** (identité fédérée GitHub) : aucun secret n'est stocké. Une seule fois, avec `az` :

```bash
az ad app create --display-name learnhub-terraform            # noter appId
az ad sp create --id <appId>
# Une identité fédérée par environnement GitHub (staging, production, rehearsal) :
az ad app federated-credential create --id <appId> --parameters '{
  "name": "github-staging",
  "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:tawounfouet/learn-focus-suite:environment:staging",
  "audiences": ["api://AzureADTokenExchange"]
}'
az role assignment create --assignee <appId> --role Contributor --scope /subscriptions/<abonnement>
```

`protect = true` (production) pose un verrou *CanNotDelete* sur le groupe de ressources : il faut en plus le droit `Microsoft.Authorization/locks/*` (rôle personnalisé, ou *Owner* sur un abonnement dédié). En local : `az login`, puis `export ARM_SUBSCRIPTION_ID=<abonnement>`.

### 2. Créer les ressources (Terraform)

```bash
cd infra
cp terraform/backend.hcl.example terraform/backend.hcl              # puis renseigner
cp terraform/stacks/staging/hetzner/terraform.tfvars.example terraform/stacks/staging/hetzner/terraform.tfvars
cp terraform/stacks/staging/edge/terraform.tfvars.example terraform/stacks/staging/edge/terraform.tfvars
export HCLOUD_TOKEN=… CLOUDFLARE_API_TOKEN=… NEON_API_KEY=…
export AWS_ACCESS_KEY_ID=… AWS_SECRET_ACCESS_KEY=…                  # jeton R2 du compartiment d'état

make init ENV=staging ROOT=hetzner && make plan ENV=staging ROOT=hetzner && make apply ENV=staging ROOT=hetzner
make init ENV=staging ROOT=edge && make plan ENV=staging ROOT=edge && make apply ENV=staging ROOT=edge
make inventory ENV=staging PROVIDER=hetzner                          # hosts.hetzner.yml et edge.yml, à committer
```

Les fichiers `terraform.tfvars` et `backend.hcl` sont ignorés par Git ; les variables `TF_VAR_<nom>` fonctionnent aussi. Avec Terraform plutôt qu'OpenTofu : ajouter `TF=terraform`.

### 3. Secrets de l'application (coffre Ansible)

```bash
make galaxy
cd ansible && ansible-vault create inventories/staging/group_vars/all/vault.yml   # clés : vault.example.yml
```

Le coffre est committé **chiffré** ; la CI refuse un coffre en clair. Pour la recette, la chaîne de connexion vient de `tofu -chdir=terraform/stacks/staging/edge output -raw database_url`.

En recette, en répétition et en production, l'API refuse de démarrer sans clés Friendly Captcha (`vault_captcha_api_key`, `vault_captcha_sitekey`) et sans clé de chiffrement de la file des e-mails (`vault_outbox_encryption_key`, au moins 32 caractères, distincte de `vault_secret_key`).

En production et en répétition, il faut aussi un jeton R2 *Object Read & Write* limité au compartiment `learnhub-<env>-backups` (pour pgBackRest) et une phrase de chiffrement des sauvegardes, **à conserver hors des serveurs** : sans elle, aucune restauration n'est possible.

### 4. Configurer les VM (Ansible)

```bash
export ANSIBLE_VAULT_PASSWORD_FILE=~/.learnhub-vault-staging
make bootstrap ENV=staging PROVIDER=hetzner   # une fois : utilisateur deploy, SSH réservé à deploy
make site ENV=staging PROVIDER=hetzner        # système, Docker, PostgreSQL, application
```

`bootstrap` se connecte avec l'utilisateur initial du fournisseur (`bootstrap_user` dans l'inventaire : `root` chez Hetzner, `lhadmin` chez Azure), reprend sa clé pour l'utilisateur `deploy` et ferme SSH aux autres comptes. Le passage suivant de `site` verrouille l'utilisateur initial s'il n'est pas `root`.

### 5. Activer le déploiement continu

Dans GitHub, *Settings › Environments*, créer `staging`, `production` (relecteurs obligatoires) et `rehearsal` :

| Type | Nom | Valeur |
| --- | --- | --- |
| Secret | `DEPLOY_SSH_KEY` | Clé privée de déploiement |
| Secret | `ANSIBLE_VAULT_PASSWORD` | Mot de passe du coffre de l'environnement |
| Secret | `HCLOUD_TOKEN`, `CLOUDFLARE_API_TOKEN`, `NEON_API_KEY` (recette) | Jetons des fournisseurs (workflow *Infra*) |
| Variable | `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` | Identité Azure (OIDC, pas de secret) |
| Secret | `TF_STATE_ACCESS_KEY_ID`, `TF_STATE_SECRET_ACCESS_KEY` | Jeton R2 du compartiment d'état |
| Variable | `DOMAIN`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_ZONE_ID`, `DEPLOY_SSH_PUBLIC_KEY` | Valeurs des `terraform.tfvars` |
| Variable | `ACTIVE_PROVIDER` | Fournisseur actif (`hetzner` par défaut) ; même valeur que `active_provider` de la racine `edge` |
| Variable | `SSH_ALLOWED_CIDRS` (facultatif) | Ex. `["203.0.113.10/32"]` |

Si le paquet GHCR de l'image est privé, ajouter au coffre `vault_registry_username` et `vault_registry_token` (jeton `read:packages`).

## Déployer

- **Recette** : automatique après chaque CI verte sur `main`.
- **Production** : `git tag v1.0.0 && git push origin v1.0.0`, puis approbation dans GitHub.
- **À la main** : workflow *Déploiement* (bouton *Run workflow*), ou `make deploy ENV=staging PROVIDER=hetzner VERSION=<sha> FRONT=front.tar.gz`.

Une version est l'image `ghcr.io/tawounfouet/learn-focus-suite-api:<sha>` et l'archive du front construite avec `npm run build:release` (mode API réelle imposé), qui contient `version.json`. Le workflow refuse un commit absent de `main` ou sans CI verte, et échoue si l'environnement n'est pas provisionné. Le playbook télécharge l'image, applique les migrations (`alembic upgrade head`), redémarre l'API et le worker de la file des e-mails, publie le front, puis contrôle `https://<domaine>/api/v1/health`, la page d'accueil et le SHA servi par `version.json`. En cas d'échec, l'image et le front précédents sont remis en service. Les migrations ne sont pas annulées : chaque migration doit rester compatible avec la version précédente du code.

## Modifier l'infrastructure

Workflow *Infra* (bouton *Run workflow*) : environnement, racine (`hetzner`, `azure` ou `edge`), action (`plan`, `apply`, ou `destroy` pour `rehearsal` uniquement). Après un `apply`, si un fichier généré change (nouvelle adresse), lancer `make inventory` et le committer.

Tests locaux, sans identifiants (fournisseurs simulés) : `make test` ; lint et syntaxe : `make check`.

## Mode maintenance

```bash
cd ansible && ansible-playbook -i inventories/<env>/hosts.<fournisseur>.yml playbooks/site.yml -e app_maintenance=true
```

Caddy sert alors une page 503 pour tout le site, sauf `/api/v1/health`. Relancer avec `-e app_maintenance=false` pour revenir à la normale. Il sert pendant une bascule de fournisseur (`docs/INFRA.md`, section 8).

## Sauvegardes (production, répétition)

Dépôt pgBackRest : `/pgbackrest/<env>/<fournisseur>` dans le compartiment `learnhub-<env>-backups`. Un serveur restauré chez un autre fournisseur lit l'ancien chemin et archive dans le sien.

```bash
ssh deploy@<ip de la VM PostgreSQL>
sudo -u postgres pgbackrest --stanza=learnhub info            # sauvegardes disponibles
sudo systemctl start pgbackrest-full.service                  # sauvegarde complète immédiate
systemctl list-timers 'pgbackrest-*'                          # prochaines exécutions
```

Restauration (serveur arrêté) : `sudo systemctl stop postgresql`, vider `/var/lib/postgresql/16/main`, puis `sudo -u postgres pgbackrest --stanza=learnhub --delta restore` (ajouter `--type=time --target="AAAA-MM-JJ HH:MM:SS+00"` pour un point précis), et `sudo systemctl start postgresql`. La bascule complète entre fournisseurs sera automatisée par `migrate.yml` (étape 7 du plan).

## Choix et limites

Les raisons détaillées sont dans les ADR : Terraform et Ansible ([0002](../docs/adr/0002-infrastructure-as-code-terraform-ansible.md)), VM portables entre fournisseurs ([0003](../docs/adr/0003-vm-autogerees-multi-fournisseur.md)), Caddy sans répartiteur de charge ([0004](../docs/adr/0004-caddy-sans-repartiteur-de-charge.md)), sauvegardes vers R2 ([0005](../docs/adr/0005-sauvegardes-pgbackrest-vers-r2.md)).

- **Proxy Cloudflare désactivé** : Caddy gère lui-même le TLS. Pour l'activer, `proxied = true` dans le module `edge` et chiffrement SSL de la zone en *Full (strict)*.
- **Fichiers de verrouillage des fournisseurs** : après le premier `make init`, lancer `tofu providers lock -platform=linux_amd64 -platform=darwin_arm64` dans chaque racine et committer `.terraform.lock.hcl`.
