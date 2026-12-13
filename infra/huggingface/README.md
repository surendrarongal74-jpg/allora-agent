---
title: ALLORA
emoji: 🤖
colorFrom: indigo
colorTo: purple
sdk: docker
app_port: 7860
pinned: false
---

# ALLORA on a free Hugging Face Space

This folder is the Space's content. It builds ALLORA from GitHub and runs the API, worker, web
and FreeLLMAPI (the free default AI) in one container. The database is external (Neon free).

Space secrets: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `ENCRYPTION_KEY`, `FREELLMAPI_UNIFIED_KEY`,
`FREELLMAPI_ENCRYPTION_KEY` (`openssl rand -hex 32` each), and optionally `GOOGLE_CLIENT_ID` /
`GOOGLE_CLIENT_SECRET` for Continue with Google (redirect URI
`https://<owner>-<space>.hf.space/api/auth/callback/google`).

Free Spaces sleep after 48 hours without visits and keep no disk; accounts and chats stay in the
database.
