#!/usr/bin/env bash
# Starts FreeLLMAPI, migrates the database, then runs the API, worker and web on port 7860.
set -euo pipefail
umask 077
: "${DATABASE_URL:?Set DATABASE_URL as a Space secret}"
: "${BETTER_AUTH_SECRET:?Set BETTER_AUTH_SECRET as a Space secret}"
: "${ENCRYPTION_KEY:?Set ENCRYPTION_KEY as a Space secret}"
: "${FREELLMAPI_UNIFIED_KEY:?Set FREELLMAPI_UNIFIED_KEY as a Space secret}"
: "${FREELLMAPI_ENCRYPTION_KEY:?Set FREELLMAPI_ENCRYPTION_KEY as a Space secret}"

# Public address: https://<owner>-<space>.hf.space (SPACE_HOST is set by Hugging Face).
HOST="${SPACE_HOST:-localhost}"
ORIGIN="https://$HOST"
export BETTER_AUTH_URL="${BETTER_AUTH_URL:-$ORIGIN}" WEB_ORIGIN="${WEB_ORIGIN:-$ORIGIN}" API_URL="${API_URL:-$ORIGIN}"
export RAKAZO_HOST="$HOST" RAKAZO_ALLOWED_HOSTS="${RAKAZO_ALLOWED_HOSTS:-$HOST,localhost,127.0.0.1}"
export SIGNUPS_ENABLED="${SIGNUPS_ENABLED:-true}"
export SCREEN_PROXY_SECRET="${SCREEN_PROXY_SECRET:-$BETTER_AUTH_SECRET}"
# No Docker inside a Space: agent computers are off; chat, coding, images and video still work.
export SANDBOX_PROVIDER=""
export CONTENT_ENCRYPTION="${CONTENT_ENCRYPTION:-on}"
export TRUSTED_PROXIES="${TRUSTED_PROXIES:-127.0.0.1}"
export CLIENT_IP_HEADER="${CLIENT_IP_HEADER:-x-forwarded-for}"

# Default AI: FreeLLMAPI on loopback, no key from anyone.
export PI_DEFAULT_PROVIDER=local PI_DEFAULT_MODEL=auto PI_DEFAULT_CREDENTIALS=host
export RAKAZO_LOCAL_MODELS=auto RAKAZO_LOCAL_MODELS_NAME=FreeLLMAPI
export RAKAZO_LOCAL_MODELS_URL=http://127.0.0.1:3001/v1 RAKAZO_LOCAL_MODELS_API_KEY="$FREELLMAPI_UNIFIED_KEY"
export RAKAZO_LOCAL_CONTEXT_WINDOW="${RAKAZO_LOCAL_CONTEXT_WINDOW:-32768}" RAKAZO_LOCAL_MAX_TOKENS="${RAKAZO_LOCAL_MAX_TOKENS:-4096}"
export MEDIA_GENERATION_PROVIDER=freellmapi MEDIA_GENERATION_BASE_URL=http://127.0.0.1:3001/v1
export MEDIA_GENERATION_API_KEY="$FREELLMAPI_UNIFIED_KEY"
export MEDIA_GENERATION_IMAGE_MODEL="${FREELLMAPI_IMAGE_MODEL:-auto}" MEDIA_GENERATION_VIDEO_MODEL="${FREELLMAPI_VIDEO_MODEL:-auto}"

trap 'kill $(jobs -pr) 2>/dev/null || true; wait || true' EXIT
trap 'exit 143' TERM

(
  cd /opt/freellmapi
  env -i PATH="$PATH" HOME=/tmp NODE_ENV=production PORT=3001 \
    ENCRYPTION_KEY="$FREELLMAPI_ENCRYPTION_KEY" FREELLMAPI_UNIFIED_KEY="$FREELLMAPI_UNIFIED_KEY" \
    PROXY_RATE_LIMIT_RPM=0 FREELLMAPI_UPDATE_CHECK=off FREELLMAPI_INSTALL_METHOD=docker \
    node server/dist/index.js
) &
until node -e "fetch('http://127.0.0.1:3001/api/ping').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; do sleep 1; done
(cd /opt/freellmapi/server && node -e "
  const Database = require('better-sqlite3');
  const db = new Database(process.env.FREEAPI_DB_PATH || '/opt/freellmapi/server/data/freeapi.db');
  db.prepare(\"INSERT INTO settings (key, value) VALUES ('unified_api_key', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value\").run(process.env.FREELLMAPI_UNIFIED_KEY);
  db.close();
") && echo "freellmapi: ready"

cd /app
pnpm --filter @rakazo/api db:deploy
pnpm --filter @rakazo/api start &
pnpm --filter @rakazo/worker start &
node --input-type=module -e '
  for (let i = 0; i < 120; i++) {
    if (await fetch("http://127.0.0.1:3100/ready").then(r => r.ok).catch(() => false)) process.exit(0);
    await new Promise(r => setTimeout(r, 1000));
  }
  throw new Error("API did not become ready");
'
env -u DATABASE_URL -u ENCRYPTION_KEY -u BETTER_AUTH_SECRET \
  pnpm --filter @rakazo/web preview --host 0.0.0.0 --port 7860 &
wait -n
exit 1
