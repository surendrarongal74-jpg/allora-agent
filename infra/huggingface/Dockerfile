# ALLORA in one container for a free Hugging Face Docker Space (2 vCPU, 16 GB RAM, port 7860).
# The Space keeps no disk, so the database lives outside it (DATABASE_URL, e.g. Neon free).
# Space secrets: DATABASE_URL, BETTER_AUTH_SECRET, ENCRYPTION_KEY, FREELLMAPI_UNIFIED_KEY,
# FREELLMAPI_ENCRYPTION_KEY, and optionally GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET.
FROM ghcr.io/tashfeenahmed/freellmapi:latest AS freellmapi

FROM node:24.22.3-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends git tini fontconfig fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable && npm install --global --ignore-scripts npm@11.21.2 && npm cache clean --force
ARG ALLORA_REPO=https://github.com/surendrarongal74-jpg/allora-agent.git
ARG ALLORA_REF=obscura-live-browser
# Bump to rebuild from the latest commit.
ARG ALLORA_BUILD=1
WORKDIR /app
RUN git clone --depth 1 --branch "$ALLORA_REF" "$ALLORA_REPO" /app && rm -rf /app/.git
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @rakazo/db generate
RUN pnpm --filter @rakazo/api --filter @rakazo/worker build
RUN RAKAZO_ALLOW_DEV_SECRETS=1 pnpm --filter @rakazo/web build
COPY --from=freellmapi --chown=1000:1000 /app /opt/freellmapi
RUN mkdir -p /data /opt/freellmapi/server/data /app/apps/web/node_modules/.vite-temp \
  && chown -R 1000:1000 /data /opt/freellmapi/server/data /app/apps/web/node_modules
ENV NODE_ENV=production DATA_DIR=/data
USER 1000
EXPOSE 7860
ENTRYPOINT ["/usr/bin/tini", "-g", "--"]
CMD ["bash", "/app/infra/huggingface/start.sh"]
