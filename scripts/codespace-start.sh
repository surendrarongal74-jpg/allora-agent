#!/usr/bin/env bash
# Starts the ALLORA server stack inside a GitHub Codespace and makes port 5173 public.
# The stack includes the built-in free model, so a new account can chat without adding a key.
# Set ALLORA_BUILD_FROM_SOURCE=0 in the Codespace to keep the prebuilt upstream app image
# instead of building this checkout's server code.
set -euo pipefail
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
for i in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 2; done
DIR="$HOME/allora-server"
mkdir -p "$DIR" && cd "$DIR"
ORIGIN="https://${CODESPACE_NAME}-5173.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
HOST="${CODESPACE_NAME}-5173.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
if [ ! -f install-images.sh ]; then
  curl -fsSLO https://raw.githubusercontent.com/elie222/rakazo/main/infra/compose/install-images.sh
fi
if [ ! -f .env ]; then bash install-images.sh --prepare-only; fi
setenv() { if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else echo "$1=$2" >> .env; fi; }
# Keeps a value the operator already set; fills one that is missing or empty.
setdefault() { grep -q "^$1=..*" .env || setenv "$1" "$2"; }
setenv BETTER_AUTH_URL "$ORIGIN"
setenv WEB_ORIGIN "$ORIGIN"
setenv API_URL "$ORIGIN"
setenv RAKAZO_HOST "$HOST"
setenv RAKAZO_ALLOWED_HOSTS "$HOST,localhost,127.0.0.1"
setenv RAKAZO_COMPUTER_MEMORY "2g"
# Codespaces cannot install the host egress rules, so restricted computers never boot.
setenv SANDBOX_COMPUTER_EGRESS open

# Built-in free model: the router runs beside the stack and is the default model for everyone
# without a model of their own (an admin can still pick another in Settings). Provider keys
# (FREE_MODEL_*_API_KEY) are optional.
cp "$REPO/infra/compose/docker-compose.free-model.yml" docker-compose.override.yml
# The failover gateway in front of the three free routers (mounted read-only by ai-gateway).
rm -rf ai-gateway && cp -r "$REPO/infra/ai-gateway" ai-gateway
setdefault RAKAZO_LOCAL_MODELS_API_KEY "fllm-$(openssl rand -hex 24)"
setenv PI_DEFAULT_PROVIDER local
setenv PI_DEFAULT_MODEL "auto:coding"
setenv PI_DEFAULT_CREDENTIALS host
setenv RAKAZO_LOCAL_MODELS "auto:coding"
setenv RAKAZO_LOCAL_MODELS_URL "http://ai-gateway:4100/v1"
setdefault RAKAZO_LOCAL_CONTEXT_WINDOW 65536
setdefault RAKAZO_LOCAL_MAX_TOKENS 8192
setdefault RAKAZO_LOCAL_MODELS_NAME "ALLORA Free"
setdefault RAKAZO_FREE_USAGE_LIMITS 1
# The free model router image is built here, not pulled from a registry.
docker compose --env-file .env -f docker-compose.images.yml -f docker-compose.override.yml build free-llm freellm || true

# Build this checkout's server code (prompts, limits, usage, free images) first, so the stack
# never starts an image that does not know these settings. If the build fails, the upstream
# image runs without free images.
BUILT=0
if [ "${ALLORA_BUILD_FROM_SOURCE:-1}" = "1" ]; then
  if docker build -f "$REPO/infra/compose/Dockerfile" -t allora/app:local "$REPO"; then
    BUILT=1
    setenv RAKAZO_IMAGE allora/app
    setenv RAKAZO_IMAGE_TAG local
  else
    echo "Building ALLORA from source failed; starting the prebuilt server." >&2
  fi
fi
if [ "$BUILT" = "0" ] && grep -q "^RAKAZO_IMAGE=allora/app$" .env; then
  setenv RAKAZO_IMAGE ghcr.io/elie222/rakazo/app
  setenv RAKAZO_IMAGE_TAG latest
fi

# Free image generation with no key (Pollinations.ai) needs this checkout's server code. A
# Pollinations key in MEDIA_GENERATION_API_KEY adds video; without one, agents say video is not
# available yet.
if [ "$BUILT" = "1" ]; then
  if ! grep -q "^MEDIA_GENERATION_PROVIDER=..*" .env || grep -q "^MEDIA_GENERATION_PROVIDER=disabled$" .env; then
    setenv MEDIA_GENERATION_PROVIDER pollinations
  fi
else
  setenv MEDIA_GENERATION_PROVIDER disabled
fi

if [ "$BUILT" = "1" ]; then bash install-images.sh --pull-never; else
  docker compose --env-file .env -f docker-compose.images.yml -f docker-compose.override.yml pull --ignore-pull-failures || true
  bash install-images.sh --pull-never
fi
gh codespace ports visibility 5173:public -c "$CODESPACE_NAME" || true
echo "ALLORA server URL: $ORIGIN"
