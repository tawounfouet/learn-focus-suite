#!/usr/bin/env bash
# Prépare PostgreSQL installé sur le poste (mode « local natif ») : rôle `learnhub` et bases
# `learnhub` et `learnhub_test`. Idempotent : peut être relancé sans effet de bord.
#
#   ./scripts/setup-native-db.sh        (ou `make db-native`)
#
# Il faut un accès administrateur à PostgreSQL. Le script essaie, dans l'ordre :
#   1. la commande donnée par PG_ADMIN (ex. PG_ADMIN="psql -U postgres -h localhost") ;
#   2. `psql -d postgres` avec l'utilisateur courant (cas de Homebrew sur macOS) ;
#   3. `sudo -u postgres psql` (cas des paquets Linux).
# Identifiants de développement uniquement, identiques à ceux de Docker Compose.
set -euo pipefail

DB_USER="${LH_DB_USER:-learnhub}"
DB_PASSWORD="${LH_DB_PASSWORD:-learnhub}"
DATABASES=(learnhub learnhub_test)

say() { printf '\033[1m%s\033[0m\n' "$*"; }
fail() {
  printf '\033[31mErreur : %s\033[0m\n' "$*" >&2
  exit 1
}

command -v psql >/dev/null || fail "psql introuvable. Installer PostgreSQL 16 (voir backend/README.md, « Local natif »)."

admin=()
if [[ -n "${PG_ADMIN:-}" ]]; then
  read -r -a admin <<<"$PG_ADMIN"
elif psql -d postgres -tAc 'select 1' >/dev/null 2>&1; then
  admin=(psql -d postgres)
elif command -v sudo >/dev/null && sudo -n -u postgres psql -d postgres -tAc 'select 1' >/dev/null 2>&1; then
  admin=(sudo -u postgres psql -d postgres)
elif command -v sudo >/dev/null && sudo -u postgres psql -d postgres -tAc 'select 1' >/dev/null; then
  admin=(sudo -u postgres psql -d postgres)
else
  fail "aucun accès administrateur à PostgreSQL. Vérifier que le serveur tourne, ou définir PG_ADMIN."
fi

run_sql() { "${admin[@]}" -v ON_ERROR_STOP=1 -qtA "$@"; }

version="$(run_sql -c 'show server_version_num')"
if ((version < 160000)); then
  say "Attention : PostgreSQL $((version / 10000)) détecté ; la production utilise PostgreSQL 16."
fi

if [[ "$(run_sql -c "select 1 from pg_roles where rolname = '${DB_USER}'")" == "1" ]]; then
  say "Rôle ${DB_USER} : déjà présent."
else
  run_sql -c "create role ${DB_USER} login password '${DB_PASSWORD}'"
  say "Rôle ${DB_USER} : créé."
fi

for db in "${DATABASES[@]}"; do
  if [[ "$(run_sql -c "select 1 from pg_database where datname = '${db}'")" == "1" ]]; then
    say "Base ${db} : déjà présente."
  else
    run_sql -c "create database ${db} owner ${DB_USER}"
    say "Base ${db} : créée."
  fi
done

say "PostgreSQL est prêt. Suite : make dev (ou ./scripts/dev-native.sh)."
