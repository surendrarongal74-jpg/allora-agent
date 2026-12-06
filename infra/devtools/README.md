# ALLORA dev tools

An MCP server that gives the agent a real build machine. It runs on the Codespace itself
(`scripts/codespace-start.sh` starts it) or as a container (`Dockerfile`, `../compose/docker-compose.devtools.yml`).

Connect it once per user in **Settings → Plugins → ALLORA Dev Tools** (or add an MCP server) at
`http://host.docker.internal:8790/mcp` on a Codespace (`http://devtools:8790/mcp` with the compose file),
with any long random bearer token. That token is the user's personal key: it names their workspace and
seals their saved GitHub, hosting and social tokens.

| Tool | What it does |
| --- | --- |
| `build_website` | New site from a prewarmed Vite + React + Tailwind + react-three-fiber template (or Next.js), built and previewed in seconds, optional deploy |
| `start_preview` / `stop_preview` | Live dev server with a public URL and an `allora-preview` block the chat shows inline |
| `project_list` / `project_read_file` / `project_write_file` / `project_exec` | Work on project files and run commands |
| `build_apk` + `job_status` | Expo app → `expo prebuild` + `gradlew assembleRelease` (or EAS), returns an APK download link |
| `deploy_website`, `set_deploy_token` | Vercel, Netlify, Cloudflare Pages |
| `set_github_token`, `github_clone`, `github_push` | Clone and push with the user's own token (sent per command, never written to `.git/config`) |
| `social_connect`, `social_post`, `social_schedule`, `social_scheduled`, `social_cancel`, `social_delete_post`, `social_analytics`, `social_comments`, `social_reply`, `social_accounts`, `social_disconnect` | X, Facebook Pages, Instagram, LinkedIn, YouTube, Telegram, Reddit through their official APIs (post, schedule, insights, comments and replies) |

Social sign-in uses the operator's OAuth apps: set `DEVTOOLS_<X|LINKEDIN|YOUTUBE|REDDIT|FACEBOOK>_CLIENT_ID`
and `_CLIENT_SECRET`, and register `https://<public 8791 address>/oauth/callback` as the redirect URI.
Without them, users paste an access token they created in the platform's developer settings.
Account creation on any platform is deliberately not supported.

Toolchain: `install-toolchain.sh` (Node LTS, pnpm, Expo/EAS, JDK 17, Gradle, Android SDK, Vercel, Netlify,
Wrangler, git, gh). Templates: `prewarm.sh` (set `PREWARM_ANDROID=1` to warm the Gradle cache too).
