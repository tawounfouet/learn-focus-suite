# Raccourcis d'infrastructure. Exemples :
#   make init ENV=staging
#   make plan ENV=staging
#   make apply ENV=staging
#   make inventory ENV=staging
#   make bootstrap ENV=staging
#   make site ENV=staging
#   make deploy ENV=staging VERSION=<sha> FRONT=../dist.tar.gz
#
# Terraform ou OpenTofu : TF=terraform pour utiliser Terraform.

ENV ?= staging
TF ?= tofu
TF_DIR := terraform/envs/$(ENV)
ANSIBLE_DIR := ansible
INVENTORY := inventories/$(ENV)/hosts.yml

.PHONY: help init fmt validate plan apply inventory galaxy bootstrap site deploy lint check

help:
	@sed -n '/^$$/q; s/^# \{0,1\}//p' Makefile

init:
	$(TF) -chdir=$(TF_DIR) init -backend-config=backend.hcl

fmt:
	$(TF) fmt -recursive terraform

validate:
	$(TF) -chdir=$(TF_DIR) validate

plan:
	$(TF) -chdir=$(TF_DIR) plan -out=tfplan

apply:
	$(TF) -chdir=$(TF_DIR) apply tfplan

# Écrit l'inventaire Ansible à partir des sorties Terraform (adresses, compartiments).
inventory:
	{ echo "# Généré par Terraform : make inventory ENV=$(ENV) (ne pas modifier à la main)."; \
	  $(TF) -chdir=$(TF_DIR) output -raw ansible_inventory; } > $(ANSIBLE_DIR)/$(INVENTORY)
	@echo "Inventaire écrit dans $(ANSIBLE_DIR)/$(INVENTORY)"

galaxy:
	cd $(ANSIBLE_DIR) && ansible-galaxy collection install -r requirements.yml

# Premier passage sur des serveurs neufs (connexion root, une seule fois).
bootstrap:
	cd $(ANSIBLE_DIR) && ansible-playbook -i $(INVENTORY) playbooks/bootstrap.yml

# Configuration complète des serveurs (système, Docker, PostgreSQL, application).
site:
	cd $(ANSIBLE_DIR) && ansible-playbook -i $(INVENTORY) playbooks/site.yml

# Déploiement d'une version : image de l'API et archive du front.
deploy:
	@test -n "$(VERSION)" || (echo "VERSION=<étiquette de l'image> est requis" && exit 1)
	@test -n "$(FRONT)" || (echo "FRONT=<archive du front> est requis" && exit 1)
	cd $(ANSIBLE_DIR) && ansible-playbook -i $(INVENTORY) playbooks/deploy.yml \
		-e app_version=$(VERSION) -e app_front_archive=$(abspath $(FRONT))

lint:
	$(TF) fmt -recursive -check terraform
	cd $(ANSIBLE_DIR) && ansible-lint

check: lint
	cd $(ANSIBLE_DIR) && for p in playbooks/*.yml; do ansible-playbook -i $(INVENTORY) $$p --syntax-check || exit 1; done
