# Raccourcis d'infrastructure. `make help` pour la liste. Exemples :
#   make init  ENV=staging ROOT=hetzner        racine Terraform du fournisseur
#   make apply ENV=staging ROOT=hetzner
#   make apply ENV=staging ROOT=edge           DNS, R2 (et Neon en recette), après le fournisseur
#   make inventory ENV=staging PROVIDER=hetzner
#   make bootstrap ENV=staging PROVIDER=hetzner
#   make site ENV=staging PROVIDER=hetzner
#   make deploy ENV=staging PROVIDER=hetzner VERSION=<sha> FRONT=../front.tar.gz
#   make migrate ENV=rehearsal FROM=hetzner TO=azure PHASE=rehearse   (bascule : README)
#
# ENV : staging, production, rehearsal. PROVIDER : hetzner, azure (aws, gcp, digitalocean à venir).
# ROOT : edge ou le nom d'un fournisseur (par défaut : PROVIDER).
# Terraform ou OpenTofu : TF=terraform pour utiliser Terraform.

ENV ?= staging
PROVIDER ?= hetzner
ROOT ?= $(PROVIDER)
TF ?= tofu

TF_ROOT := terraform/stacks/$(ENV)/$(ROOT)
BACKEND := $(abspath terraform/backend.hcl)
ANSIBLE_DIR := ansible
INVENTORY := inventories/$(ENV)/hosts.$(PROVIDER).yml
GENERATED := \# Généré par Terraform : make inventory ENV=$(ENV) PROVIDER=$(PROVIDER) (ne pas modifier à la main).

.PHONY: help init fmt validate plan apply destroy inventory galaxy bootstrap site deploy migrate test lint check

help: ## Afficher cette aide
	@sed -n '2,13p' Makefile | sed 's/^# \{0,1\}//'
	@echo
	@grep -E '^[a-z-]+:.*## ' Makefile | awk -F':.*## ' '{ printf "  %-10s %s\n", $$1, $$2 }'

init: ## Initialiser une racine (état dans R2, backend.hcl)
	$(TF) -chdir=$(TF_ROOT) init -backend-config=$(BACKEND)

fmt: ## Formater le code Terraform
	$(TF) fmt -recursive terraform

validate: ## Valider une racine
	$(TF) -chdir=$(TF_ROOT) validate

plan: ## Calculer les changements d'une racine
	$(TF) -chdir=$(TF_ROOT) plan -out=tfplan

apply: ## Appliquer le plan calculé
	$(TF) -chdir=$(TF_ROOT) apply tfplan

destroy: ## Détruire une racine (rehearsal, environnements temporaires)
	$(TF) -chdir=$(TF_ROOT) destroy

inventory: ## Écrire l'inventaire Ansible (fournisseur) et les variables de la couche commune
	{ echo "$(GENERATED)"; $(TF) -chdir=terraform/stacks/$(ENV)/$(PROVIDER) output -raw ansible_inventory; } \
		> $(ANSIBLE_DIR)/$(INVENTORY)
	{ echo "$(GENERATED)"; echo "---"; $(TF) -chdir=terraform/stacks/$(ENV)/edge output -raw ansible_vars; } \
		> $(ANSIBLE_DIR)/inventories/$(ENV)/group_vars/all/edge.yml
	@echo "Écrits : $(ANSIBLE_DIR)/$(INVENTORY), $(ANSIBLE_DIR)/inventories/$(ENV)/group_vars/all/edge.yml"

galaxy: ## Installer les collections Ansible
	cd $(ANSIBLE_DIR) && ansible-galaxy collection install -r requirements.yml

bootstrap: ## Premier passage sur des VM neuves (utilisateur initial du fournisseur)
	cd $(ANSIBLE_DIR) && ansible-playbook -i $(INVENTORY) playbooks/bootstrap.yml

site: ## Configuration complète des VM (système, Docker, PostgreSQL, application)
	cd $(ANSIBLE_DIR) && ansible-playbook -i $(INVENTORY) playbooks/site.yml

deploy: ## Déployer une version : VERSION=<étiquette de l'image> FRONT=<archive du front>
	@test -n "$(VERSION)" || (echo "VERSION=<étiquette de l'image> est requis" && exit 1)
	@test -n "$(FRONT)" || (echo "FRONT=<archive du front> est requis" && exit 1)
	cd $(ANSIBLE_DIR) && ansible-playbook -i $(INVENTORY) playbooks/deploy.yml \
		-e app_version=$(VERSION) -e app_front_archive=$(abspath $(FRONT))

migrate: ## Bascule FROM → TO : PHASE=rehearse, cutover, finalize ou abort (docs/INFRA.md, section 8)
	@test -n "$(FROM)" -a -n "$(TO)" -a -n "$(PHASE)" || (echo "FROM=, TO= et PHASE= sont requis" && exit 1)
	cd $(ANSIBLE_DIR) && ansible-playbook -i inventories/$(ENV)/hosts.$(FROM).yml -i inventories/$(ENV)/hosts.$(TO).yml \
		playbooks/migrate.yml -e migrate_from=$(FROM) -e migrate_to=$(TO) -e migrate_phase=$(PHASE)

test: ## Tests Terraform (modules, fournisseurs simulés) et contrat des modules de calcul
	python3 terraform/tests/check_contract.py
	for m in terraform/modules/*/; do \
		if [ -d "$$m/tests" ]; then $(TF) -chdir=$$m init -backend=false -input=false >/dev/null && $(TF) -chdir=$$m test || exit 1; fi; \
	done

lint: ## Format Terraform et ansible-lint
	$(TF) fmt -recursive -check terraform
	cd $(ANSIBLE_DIR) && ansible-lint

check: lint ## Lint et syntaxe de tous les playbooks pour chaque inventaire
	cd $(ANSIBLE_DIR) && for inv in inventories/*/hosts.*.yml; do \
		for p in playbooks/*.yml; do ansible-playbook -i $$inv $$p --syntax-check >/dev/null || exit 1; done; \
	done
