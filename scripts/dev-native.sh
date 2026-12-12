#!/usr/bin/env bash
# Lance LearnHub en mode « local natif », sans Docker : Mailpit, l'API (uvicorn, rechargement
# automatique) et le front (Vite branché sur l'API). Ctrl-C arrête les trois.
#
#   ./scripts/dev-native.sh            (ou `make dev`)
#   ./scripts/dev-native.sh --seed     charge aussi les données de démonstration
#
# Variables : LH_SKIP_MAILPIT=1 pour ne pas lancer Mailpit (déjà lancé comme service, ou absent).
# Prérequis et mise en place : backend/README.md, section « Local natif ».
# Compatible avec le bash 3.2 de macOS.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/backend"
API_PORT=8000
FRONT_PORT=8080
SEED=0
for arg in "$@"; do
  case "$arg" in
    --seed) SEED=1 ;;
    -h | --help)
      sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Option inconnue : $arg" >&2
      exit 2
      ;;
  esac
done

say() { printf '\033[1m%s\033[0m\n' "$*"; }
fail() {
  printf '\033[31mErreur : %s\033[0m\n' "$*" >&2
  exit 1
}
port_open() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

# --- Prérequis ---------------------------------------------------------------------------
command -v uv >/dev/null || fail "uv introuvable (https://docs.astral.sh/uv/)."
command -v node >/dev/null || fail "Node.js introuvable (version 22 attendue)."
command -v npm >/dev/null || fail "npm introuvable."
node_major="$(node -p 'process.versions.node.split(".")[0]')"
((node_major >= 22)) || say "Attention : Node.js ${node_major} détecté, la CI utilise Node.js 22."

if command -v pg_isready >/dev/null; then
  pg_isready -q -h localhost -p 5432 || fail "PostgreSQL ne répond pas sur localhost:5432. Le démarrer, puis lancer make db-native."
else
  port_open 5432 || fail "PostgreSQL ne répond pas sur localhost:5432."
fi

for port in "$API_PORT" "$FRONT_PORT"; do
  if port_open "$port"; then
    fail "le port $port est déjà utilisé (Docker Compose est peut-être lancé : docker compose down)."
  fi
done

start_mailpit=1
if [[ "${LH_SKIP_MAILPIT:-0}" == "1" ]]; then
  start_mailpit=0
elif port_open 1025; then
  say "Un serveur SMTP écoute déjà sur le port 1025 (Mailpit lancé comme service ?) : il sera utilisé."
  start_mailpit=0
elif ! command -v mailpit >/dev/null; then
  fail "Mailpit introuvable. L'installer (voir backend/README.md), ou relancer avec LH_SKIP_MAILPIT=1."
fi

start_s3=1
if [[ "${LH_SKIP_S3:-0}" == "1" ]]; then
  start_s3=0
elif port_open 9100; then
  say "Un service écoute déjà sur le port 9100 (s3rver ?) : il sera utilisé pour les médias."
  start_s3=0
fi

# --- Préparation --------------------------------------------------------------------------
if [[ ! -f "$BACKEND/.env" ]]; then
  cp "$BACKEND/.env.example" "$BACKEND/.env"
  say "backend/.env créé à partir de backend/.env.example."
fi

say "Dépendances Python…"
(cd "$BACKEND" && uv sync --frozen --quiet)
if [[ ! -d "$ROOT/node_modules" ]]; then
  say "Dépendances du front…"
  (cd "$ROOT" && npm ci --no-audit --no-fund)
fi

say "Migrations…"
(cd "$BACKEND" && uv run --frozen alembic upgrade head)
if ((SEED)); then
  say "Données de démonstration…"
  (cd "$BACKEND" && uv run --frozen python -m app.scripts.seed)
fi

# --- Lancement ----------------------------------------------------------------------------
# Chaque processus est lancé dans son propre groupe (set -m) : l'arrêt vise ces groupes
# (processus enfants de uvicorn et de Vite compris), jamais le shell appelant.
set -m
pids=()
groups=()
cleanup() {
  trap - EXIT INT TERM
  for group in "${groups[@]:-}"; do
    [[ -n "$group" ]] && kill -TERM -- "-$group" 2>/dev/null || true
  done
}
stop() {
  say "Arrêt de LearnHub."
  cleanup
  exit 0
}
trap cleanup EXIT
trap stop INT TERM

# Lance une commande dont chaque ligne de sortie est préfixée par son nom.
run() {
  local name="$1" dir="$2" pid
  shift 2
  (cd "$dir" && exec "$@") 2>&1 | awk -v p="[$name] " '{ print p $0; fflush() }' &
  pid="$!"
  pids+=("$pid")
  groups+=("$(ps -o pgid= -p "$pid" | tr -d ' ')")
}

if ((start_mailpit)); then
  run mail "$ROOT" mailpit --smtp 127.0.0.1:1025 --listen 127.0.0.1:8025
fi
if ((start_s3)); then
  # API S3 locale pour les médias (dépôts directs depuis le navigateur, CORS ouvert).
  mkdir -p "$ROOT/.s3data"
  run s3 "$ROOT" npx --yes s3rver@3.7.1 -d .s3data -p 9100 --configure-bucket media scripts/s3rver-cors.xml
fi
run api "$BACKEND" uv run --frozen uvicorn app.main:app --reload --host 127.0.0.1 --port "$API_PORT"
run web "$ROOT" npm run dev:api -- --host 127.0.0.1 --port "$FRONT_PORT" --strictPort

# Attente de l'API, puis récapitulatif.
for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:$API_PORT/api/v1/health" >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done
if curl -fsS "http://127.0.0.1:$API_PORT/api/v1/health" >/dev/null 2>&1; then
  say ""
  say "LearnHub (local natif) est lancé :"
  say "  Front           http://localhost:$FRONT_PORT"
  say "  API             http://localhost:$API_PORT/api/v1/docs"
  say "  E-mails         http://localhost:8025"
  say "  Médias (S3)     http://localhost:9100"
  say "  Arrêt           Ctrl-C"
  say ""
else
  say "L'API ne répond pas encore : voir les journaux [api] ci-dessus."
fi

# S'arrête dès qu'un des processus s'arrête ; le nettoyage arrête les autres.
while :; do
  for pid in "${pids[@]}"; do
    if ! kill -0 "$pid" 2>/dev/null; then
      say "Un processus s'est arrêté : arrêt des autres."
      exit 1
    fi
  done
  sleep 1
done
