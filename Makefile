# Raccourcis de développement local. `make help` pour la liste.
# Infrastructure (Terraform, Ansible) : voir infra/Makefile.

.PHONY: help dev dev-docker db-native seed test-api

help: ## Afficher cette aide
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{ printf "  %-12s %s\n", $$1, $$2 }'

dev: ## Local natif (sans Docker) : Mailpit, API et front. SEED=1 charge les données de démonstration
	./scripts/dev-native.sh $(if $(SEED),--seed)

dev-docker: ## Local Docker : PostgreSQL, Mailpit et API (lancer le front avec npm run dev:api)
	docker compose up

db-native: ## Créer le rôle et les bases dans le PostgreSQL installé sur le poste
	./scripts/setup-native-db.sh

seed: ## Charger les données de démonstration (idempotent)
	cd backend && uv run python -m app.scripts.seed

test-api: ## Tests du backend (PostgreSQL local, base learnhub_test)
	cd backend && uv run pytest
