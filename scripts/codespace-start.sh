#!/usr/bin/env bash
# Starts the ALLORA server stack inside a GitHub Codespace and makes port 5173 public.
set -euo pipefail
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
for i in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 2; done
DIR="$HOME/allora-server"
mkdir -p "$DIR" && cd "$DIR"
ORIGIN="https://${CODESPACE_NAME}-5173.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
HOST="${CODESPACE_NAME}-5173.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
# This repo's own installer: it layers the FreeLLMAPI override and generates its keys.
cp "$REPO/infra/compose/install-images.sh" install-images.sh
if [ ! -f .env ]; then bash install-images.sh --prepare-only; fi
setenv() { if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else echo "$1=$2" >> .env; fi; }
for key in FREELLMAPI_UNIFIED_KEY FREELLMAPI_ENCRYPTION_KEY; do
  grep -Eq "^$key=[^[:space:]]" .env || setenv "$key" "$(openssl rand -hex 32)"
done
# Default AI: FreeLLMAPI beside the server, so chat works with no API key. install-images.sh
# layers docker-compose.override.yml on its own; the keys above must exist first.
cp "$REPO/infra/compose/docker-compose.freellmapi.yml" docker-compose.override.yml
# The agent's build machine: the dev tools MCP server runs on the Codespace itself, where the
# toolchain from infra/devtools/install-toolchain.sh lives and preview ports can be made public.
cp "$REPO/infra/compose/docker-compose.codespace-devtools.yml" docker-compose.extra.yml
setenv BETTER_AUTH_URL "$ORIGIN"
setenv WEB_ORIGIN "$ORIGIN"
setenv API_URL "$ORIGIN"
setenv RAKAZO_HOST "$HOST"
setenv RAKAZO_ALLOWED_HOSTS "$HOST,localhost,127.0.0.1"
setenv RAKAZO_COMPUTER_MEMORY "2g"
# Continue with Google: set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET as Codespaces secrets.
# The Google OAuth client's redirect URI is $ORIGIN/api/auth/callback/google.
for key in GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET; do
  if [ -n "${!key:-}" ]; then setenv "$key" "${!key}"; fi
done
# Toolchain (first start only, if postCreate did not finish it), then the dev tools server.
command -v sdkmanager >/dev/null 2>&1 || [ -x "$HOME/android-sdk/cmdline-tools/latest/bin/sdkmanager" ] ||
  bash "$REPO/infra/devtools/install-toolchain.sh" > /tmp/allora-toolchain.log 2>&1 || true
bash "$REPO/infra/devtools/start.sh" || true
bash install-images.sh
gh codespace ports visibility 5173:public -c "$CODESPACE_NAME" || true
# FreeLLMAPI's dashboard (127.0.0.1:3001) stays private: open it from the Ports tab only.
gh codespace ports visibility 3001:private -c "$CODESPACE_NAME" >/dev/null 2>&1 || true
# APK downloads and social sign-in redirects are public; the MCP port 8790 stays private.
gh codespace ports visibility 8791:public -c "$CODESPACE_NAME" >/dev/null 2>&1 || true
echo "ALLORA server URL: $ORIGIN"
echo "Dev tools: connect an MCP server at http://host.docker.internal:8790/mcp (any long random token)."
