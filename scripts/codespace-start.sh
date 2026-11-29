#!/usr/bin/env bash
# Starts the ALLORA server inside a GitHub Codespace (see docs/self-host-codespaces.md).
# Runs on every codespace start; its output goes to /tmp/allora-server.log.
#
# First start: generates secrets in ~/.allora/codespace.env, installs and builds.
# Every start: rebuilds if the checked-out commit changed, migrates the database, makes sure
# the owner account exists, then runs the API, worker and web server on port 5173.
set -euo pipefail
cd "$(dirname "$0")/.."

log() { printf '[allora] %s\n' "$*"; }
random_hex() { node -e "process.stdout.write(require('node:crypto').randomBytes($1).toString('hex'))"; }

# --- Secrets, created once and kept for the life of the codespace ---
STATE_DIR="$HOME/.allora"
SECRETS="$STATE_DIR/codespace.env"
mkdir -p "$STATE_DIR" && chmod 700 "$STATE_DIR"
if [[ ! -f "$SECRETS" ]]; then
  umask 077
  {
    echo "BETTER_AUTH_SECRET=$(random_hex 32)"
    echo "ENCRYPTION_KEY=$(random_hex 32)"
    echo "SCREEN_PROXY_SECRET=$(random_hex 32)"
    echo "SANDBOX_SUPERVISOR_TOKEN=$(random_hex 32)"
    echo "OWNER_EMAIL=${OWNER_EMAIL:-${GITHUB_USER:-owner}@users.noreply.github.com}"
    echo "OWNER_PASSWORD=$(random_hex 12)"
  } > "$SECRETS"
  log "Created $SECRETS with new random secrets."
fi
set -a
# shellcheck disable=SC1090
source "$SECRETS"
set +a

# --- Public address of this codespace's port 5173 ---
if [[ -n "${CODESPACE_NAME:-}" ]]; then
  HOST="${CODESPACE_NAME}-5173.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
  ORIGIN="https://$HOST"
else
  HOST="localhost"
  ORIGIN="http://localhost:5173"
fi

export DATABASE_URL="${DATABASE_URL:-postgres://allora:allora@localhost:5432/allora}"
export DATABASE_MIGRATION_URL="${DATABASE_MIGRATION_URL:-$DATABASE_URL}"
export BETTER_AUTH_URL="$ORIGIN"
export WEB_ORIGIN="$ORIGIN"
export ALLORA_HOST="$HOST"
export ALLORA_ALLOWED_HOSTS="$HOST,localhost,127.0.0.1"
export SIGNUPS_ENABLED="${SIGNUPS_ENABLED:-false}"
export CONTENT_ENCRYPTION="${CONTENT_ENCRYPTION:-on}"
export TRUSTED_PROXIES="${TRUSTED_PROXIES:-127.0.0.1}"
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0

# --- Install and build when the checked-out commit changes ---
sudo corepack enable >/dev/null 2>&1 || corepack enable
BUILT_MARK="$STATE_DIR/built-commit"
COMMIT="$(git rev-parse HEAD 2>/dev/null || echo unknown)"
if [[ "$(cat "$BUILT_MARK" 2>/dev/null)" != "$COMMIT" ]]; then
  log "Installing dependencies and building (first start takes 10 to 20 minutes)..."
  pnpm install --frozen-lockfile
  pnpm --filter @allora/db generate
  pnpm --filter @allora/api --filter @allora/worker build
  NODE_OPTIONS="--max-old-space-size=6144" ALLORA_ALLOW_DEV_SECRETS=1 pnpm --filter @allora/web build
  echo "$COMMIT" > "$BUILT_MARK"
fi

# --- Database ---
# Only now: during install, NODE_ENV=production would skip the build tools.
export NODE_ENV=production
log "Waiting for PostgreSQL..."
for _ in $(seq 1 60); do
  node -e "const s=require('node:net').connect(5432,'127.0.0.1',()=>process.exit(0));s.on('error',()=>process.exit(1))" && break
  sleep 2
done
log "Running database migrations..."
pnpm --filter @allora/api db:deploy
pnpm --filter @allora/api exec node dist/cli/bootstrap-owner.js
unset OWNER_PASSWORD DATABASE_MIGRATION_URL

# --- Port 5173 public (needs the codespace token's permission; otherwise set it in the Ports tab) ---
if [[ -n "${CODESPACE_NAME:-}" ]]; then
  gh codespace ports visibility 5173:public -c "$CODESPACE_NAME" >/dev/null 2>&1 \
    || log "Could not make port 5173 public automatically. Set it to Public in the Ports tab."
fi

# --- Run the server; any process exiting stops the others ---
trap 'kill $(jobs -pr) 2>/dev/null || true; wait || true' EXIT
pnpm --filter @allora/api start &
pnpm --filter @allora/worker start &
(
  for _ in $(seq 1 90); do
    curl -fsS -o /dev/null http://127.0.0.1:3100/ready && break
    sleep 2
  done
  exec env -u DATABASE_URL -u ENCRYPTION_KEY -u BETTER_AUTH_SECRET \
    pnpm --filter @allora/web preview --host 0.0.0.0 --port 5173
) &
log "ALLORA is starting at $ORIGIN"
log "Sign in as $OWNER_EMAIL. The password is OWNER_PASSWORD in $SECRETS."
wait -n
log "A server process stopped; see the lines above. Restart with: bash scripts/codespace-start.sh"
exit 1
