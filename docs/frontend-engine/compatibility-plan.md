# Frontend engine: compatibility plan

This plan covers how bots build professional websites, web apps and native Android apps on their own computer, and how that fits the existing architecture. Stage 1 adds model-facing skills and a visual QA command. It changes no agent, auth, memory, model provider or runtime code.

## What exists today

| Concern                       | Where it lives                                                                                                                                                                                                                                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent run loop                | `packages/adapters/src/runs/executor/executor.ts` starts a run; `runs/turn/run-turn.ts`, `run-model-turn.ts` and `tool-loop.ts` drive each model turn and its tool calls; `runtime/pi/` is the model runtime (`pi-runtime.ts`, `pi-session.ts`).                                                                |
| Run assembly and instructions | `packages/adapters/src/runs/assembly/run-assembly.ts` builds context; `run-instructions.prompt.ts` holds the computer guidance the model reads.                                                                                                                                                                 |
| Tool definitions              | `packages/adapters/src/tools/*.tool-definition.ts` (computer, files, shell, browser, skills, fleet). Execution is in `runs/tools/run-tools*.ts`, gated by `run-tool-gate.ts` and the approval lists.                                                                                                            |
| Skills                        | Built-in SKILL.md recipes in `packages/adapters/src/tools/builtin-skills.prompt.ts`, served by `skill-tools.ts` through `skill_read`; user skills are stored per bot. Format helpers are `buildSkillMd` and `parseSkillMd` in `packages/core/src/skills/agent-skill.ts`.                                        |
| Computer                      | Providers under `packages/adapters/src/providers/computer/<id>/`, lifecycle in `computers/`, shell and sandbox plumbing in `computers/sandbox/`. Capabilities come from each provider's descriptor through `sandboxKindCapabilities`.                                                                           |
| Computer image                | `infra/sandboxes/computer/Dockerfile`: Debian with Xvfb, noVNC, a visible Chromium the user can watch, `agent-browser`, a headless page browser, `uv`, `gh`, ImageMagick and Python 3. It has no Node.js. Containers run as uid 1000 without privilege escalation, so nothing is installed with apt at runtime. |
| Browser                       | Page tools (`browser_navigate`, `browser_snapshot`, `browser_act`) in `packages/adapters/src/browser/`; desktop control through `computer_observe`, `computer_act`, `open_path` and `launch_app`.                                                                                                               |
| Files                         | `list_files`, `read_file`, `write_file`, `attach_file` and `shell` act on the bot's persistent home (`tools/workspace-file-tools.ts`, `runs/tools/run-tools-files.ts`). Attached HTML becomes a versioned artifact.                                                                                             |
| Existing page generation      | The Pages kit in `packages/page-kit` (JSX compiled with sucrase, rendered in an isolated viewer, guide in `guide.ts`) and `save_page` in `runs/tools/run-tools-pages.ts`. Pages are reports and dashboards inside ALLORA, not standalone sites.                                                                 |
| Build and preview             | No dedicated preview surface for bot-built apps. A bot runs a dev server in its computer and opens it with `open_path`; the user watches the visible browser through the remote desktop.                                                                                                                        |

## Design of the engine

The engine is a set of skills plus tools in the computer, not a new runtime. That keeps it provider neutral and lets any capable model use it.

1. Design intelligence: the "Build a website" skill makes the bot pin down goal, audience and content, pick a category template (landing, SaaS, portfolio, e-commerce, dashboard), and write `DESIGN.md` with direction, type scale, spacing scale, color roles and sitemap before any code. Tokens become one CSS variable source mapped into Tailwind.
2. Component discovery: search registries before writing components, add through the shadcn CLI, and check each dependency's license and maintenance with `npm view`. Added packages and licenses are recorded in `DESIGN.md`.
3. Live preview: the dev server runs in the bot's computer and opens in the visible browser.
4. Visual QA: `rakazo-frontend-qa` screenshots three viewports and reports layout, accessibility and runtime failures, with optional Lighthouse and Pa11y. The "Visual QA" skill loops fix and re-check until clean and forbids declaring success on a compile alone.
5. Android: a separate skill with Kotlin, Compose, Material 3 and a Now in Android style layering, honest about missing SDKs.

## Libraries and reference projects

Licenses were read from the npm registry (`/latest`) and the GitHub repository license API on 2026-12-08.

| Project                                     | License                       | How it is used                                                                                                                        |
| ------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| shadcn/ui (`shadcn` CLI)                    | MIT                           | Default component source in generated apps, added with `npx shadcn@latest add`. Already the product's own UI base.                    |
| Radix UI (`radix-ui`)                       | MIT                           | Accessible primitives under generated components.                                                                                     |
| Base UI (`@base-ui/react`)                  | MIT                           | Alternative primitives; the product's own shadcn setup uses it.                                                                       |
| Lucide (`lucide-react`)                     | ISC                           | Icons in generated apps.                                                                                                              |
| Tremor (`@tremor/react`, Tremor Raw blocks) | Apache-2.0                    | Dashboard charts and blocks. The npm package's repository is less active, so prefer copy-in blocks.                                   |
| Magic UI                                    | MIT                           | Occasional motion components, added from its registry after reading the source.                                                       |
| React Bits                                  | MIT plus Commons Clause       | Use only with the user's agreement: Commons Clause limits selling the software itself. The skill tells the bot to flag such licenses. |
| 21st.dev Magic MCP (`@21st-dev/magic`)      | ISC                           | Optional component generation source a user can connect as an MCP server. Not bundled; it needs the user's own key.                   |
| Motion (`motion`)                           | MIT                           | Animation in generated apps when CSS is not enough.                                                                                   |
| Tailwind CSS, Vite, Next.js                 | MIT                           | Default stack for generated apps.                                                                                                     |
| Playwright                                  | Apache-2.0                    | Drives the QA command (Python package, pinned to the repo's Playwright version).                                                      |
| Lighthouse                                  | Apache-2.0                    | Optional performance and accessibility scores through `npx`.                                                                          |
| Pa11y                                       | LGPL-3.0                      | Optional WCAG2AA check run as an external command through `npx`; not linked or redistributed.                                         |
| Storybook                                   | MIT                           | Later stage: component previews in generated apps.                                                                                    |
| Lottie (`lottie-web`, `lottie-android`)     | MIT, Apache-2.0               | Illustrative animation in web and Android apps.                                                                                       |
| Now in Android                              | Apache-2.0                    | Architecture reference only.                                                                                                          |
| bolt.diy                                    | MIT                           | Studied, not merged: in-browser app generation with a file tree, terminal and preview.                                                |
| Dyad                                        | Apache-2.0 (except `src/pro`) | Studied, not merged: local app builder with a preview pane and component-level edits.                                                 |
| Onlook                                      | Apache-2.0                    | Studied, not merged: visual editing that maps a selected element back to its source.                                                  |
| Screenshot-to-code                          | MIT                           | Studied, not merged: image to code with side-by-side comparison, the basis of the "Screenshot to code" skill.                         |
| OpenHands                                   | MIT                           | Studied, not merged: sandboxed agent with a browser and file workspace, close to ALLORA's existing computer.                          |

## Stage 1 (this change)

- Four built-in skills in `packages/adapters/src/tools/frontend-skills.prompt.ts`: Build a website, Visual QA, Build an Android app, Screenshot to code.
- `infra/sandboxes/computer/rakazo-frontend-qa`, copied into the computer image. It is a `uv` script that fetches its pinned Playwright on first run and drives the image's own Chromium. Offline tests in `test_frontend_qa.py`, run from the supervisor's vitest suite.
- ALLORA logo and mascot across app icons, favicons, the brand kit, the README and the marketing hero.

## Not implemented yet

- Node.js is not in the computer image. The skill tells the bot to install a checksum-verified Node tarball into its home; a later stage preinstalls it.
- Playwright's Python package is downloaded on first QA run, which needs network access. Lighthouse and Pa11y are fetched by `npx` on demand.
- No preview pane in the chat UI; the user watches the computer's browser.
- No component-level edit requests (select an element in the preview and ask for a change).
- No Storybook integration.
- No deploy flow. Deploys rely on the existing approval lists; a dedicated approval for publishing a site is not built.
- No Android SDK in the image, so Android builds only run where the user provides one.
- No evals for the new skills yet.

## Roadmap

1. Stage 1: skills, QA command, branding (this change).
2. Stage 2: computer image preinstalls Node LTS, pnpm and the QA command's Playwright package, with checksums, so the first build and QA run need no downloads.
3. Stage 3: a preview pane in chat that shows the bot's running app, with a viewport switch, on web and desktop and a safe fallback on mobile.
4. Stage 4: component-level edit requests from the preview, mapping a selected element to its source file.
5. Stage 5: Storybook in generated apps, with the QA command checking each story.
6. Stage 6: deploys behind an explicit approval card, with secrets kept out of generated code and environment files.
7. Evals for site quality judged with a versioned rubric, run before and after prompt changes.
