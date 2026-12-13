#!/usr/bin/env bash
# Starts the dev tools MCP server in the background (idempotent), prewarming templates first
# when they are missing. Logs go to $DEVTOOLS_DATA_DIR/devtools.log.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export DEVTOOLS_DATA_DIR="${DEVTOOLS_DATA_DIR:-$HOME/.allora-devtools}"
mkdir -p "$DEVTOOLS_DATA_DIR"
[ -f "$HOME/.bashrc" ] && source <(grep -E '^export (ANDROID_HOME|PATH)' "$HOME/.bashrc" || true)
# The server secret seals stored tokens together with each user's own key.
if [ -z "${DEVTOOLS_SECRET:-}" ]; then
  [ -f "$DEVTOOLS_DATA_DIR/.secret" ] || (umask 077; openssl rand -hex 32 > "$DEVTOOLS_DATA_DIR/.secret")
  export DEVTOOLS_SECRET="$(cat "$DEVTOOLS_DATA_DIR/.secret")"
fi
if curl -fs "http://127.0.0.1:${DEVTOOLS_PORT:-8790}/health" >/dev/null 2>&1; then
  echo "allora-devtools already running"; exit 0
fi
nohup node "$HERE/server.mjs" >> "$DEVTOOLS_DATA_DIR/devtools.log" 2>&1 &
echo "allora-devtools started on :${DEVTOOLS_PORT:-8790}/mcp"
# Templates prewarm after the server is up, so the server is usable while they install.
nohup bash "$HERE/prewarm.sh" >> "$DEVTOOLS_DATA_DIR/prewarm.log" 2>&1 &
