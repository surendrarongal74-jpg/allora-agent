# Building and verifying web projects

ALLORA can build a web app inside a bot's computer and keep working on it until it is checked, not just written. The agent scaffolds a project, runs its dev server, edits it, rolls changes back, edits what the user points at, compares the render with a reference image, and verifies the running app with real browser, performance and accessibility checks. It repeats until the checks pass or its attempts run out.

Everything runs in the bot's computer. The server never starts a browser, and no hosted service is required.

## Tools

| Tool | What it does |
| --- | --- |
| `web_project` | `guide`, `scaffold`, `preview`, `edit`, `checkpoint`, `history`, `diff`, `restore` |
| `web_project_visual_edit` | `add_ids`, `find`, `edit`, `remove_ids`: map elements on the page to their source and change them there |
| `web_project_verify` | Run checks against the running app and return a verdict, the failures to fix first and the next step |

Names, descriptions and schemas live in `packages/adapters/src/tools/builtin-web-project.tool-definition.ts`; the workflow the model reads lives in `packages/adapters/src/web-projects/web-projects.prompt.ts`.

## Layers

- **Contracts** (`packages/contracts/src/web-projects`): the shape of every check result and of the verification report.
- **Core** (`packages/core/src/web-projects`, `packages/core/src/primitives/text-edits.ts`): pure, offline logic. The project template, aggregating check results into a verdict (`verification.ts`), the retry loop that decides whether to fix, finish or stop (`verification-loop.ts`), pixel comparison with named regions (`visual-diff.ts`), source ids for JSX elements (`jsx-source-ids.ts`), and exact find-and-replace edits.
- **Adapters** (`packages/adapters/src/web-projects`): the workflow over a `ProjectComputer` (a shell and files). Scaffold and preview, checkpoints, the verification runner and its engines, and the image codec.
- **Check engines** (`packages/adapters/src/providers/site-check/<id>/`): each engine is an ES module the runner loads inside the computer, beside the packages it pins. An engine declares which check kinds it provides; the first registered engine providing a kind answers it. The toolchain installs once per computer under `~/.allora/site-check` and reinstalls only when an engine's pins change.
- **Run tools** (`packages/adapters/src/runs/tools/run-tools-web-projects.ts`): input validation and authorization for the three tools.

## The loop

1. Scaffold a React and utility CSS starter with a component preview page.
2. Preview: install dependencies when they changed and start the dev server in the background.
3. Edit with find-and-replace edits, applied as one change. Every edit and restore is a checkpoint, so any step can be undone.
4. Verify with any of `smoke`, `audit`, `accessibility`, `components` and `visual`. Results are aggregated against thresholds into `passed`, `failed` or `incomplete`, each attempt is logged in the project's `.allora/verification-log.json`, and the result says whether to fix, complete the checks, finish or stop.

## Running it locally and in CI

```sh
pnpm test:site-checks starter            # scaffold the starter, serve it and verify it
pnpm test:site-checks url <served-url>   # verify an app that is already served
```

`.github/workflows/site-checks.yml` scaffolds a starter, serves it and verifies it with the real engines. It needs no secrets. The product's own web app is not verified there: served without its API, its API requests fail, so `url` mode is for apps that are served whole.

## Deeper debugging with Chrome DevTools

The built-in checks give a verdict. When a failure needs a closer look, an operator can give bots [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp) as an optional MCP server: performance traces, console messages and network requests, screenshots, and an accessibility tree, all from a real Chrome. In Settings, add a server, choose STDIO and start from **Chrome DevTools**. It runs a pinned `chrome-devtools-mcp` through `npx`, headless, with a throwaway profile and usage statistics off.

It is off by default and needs no secrets: the deployment sets `MCP_STDIO_ENABLED=true`, allows `npx` in `MCP_STDIO_ALLOWED_COMMANDS`, and has Chrome and Node 20.19 or newer where the API and worker run. Stdio servers run there, not in the bot's computer, so Chrome reaches a preview only through an address the server can open, such as a published page or a forwarded port. Use it alongside the Playwright, Lighthouse and Pa11y engines: they decide whether a build passes, and DevTools explains why one does not.

## Known gaps

- The computer image does not include Node yet. The tools detect this and ask the agent to install it.
- The JSX scanner does not understand regex literals, so a file using them may get fewer source ids.
- Visual edit finds ids by text or class search, not by clicking on the page.
- Visual edits change class names, attributes and text, not inline style objects.
- The dev server stops when the computer sleeps; `preview` starts it again.

## Credits

This work builds on ideas from these open source projects.

- [bolt.diy](https://github.com/stackblitz-labs/bolt.diy): scaffolding a project, running its dev server and previewing it while the agent edits.
- [Dyad](https://github.com/dyad-sh/dyad): a checkpoint for every change and one-step rollback.
- [Onlook](https://github.com/onlook-dev/onlook): stamping JSX elements with source ids so a visual edit lands in the right line of code.
- [Screenshot to Code](https://github.com/abi/screenshot-to-code): building from a reference image and comparing the render with it.
- [OpenHands](https://github.com/All-Hands-AI/OpenHands): an agent loop that verifies its own work and retries with the failures in hand.
- [Playwright](https://playwright.dev): loading the page in a real browser, running interactions and taking screenshots.
- [Storybook](https://storybook.js.org): Component Story Format examples, rendered one at a time.
- [Lighthouse](https://github.com/GoogleChrome/lighthouse): performance, best practices and SEO scores.
- [Pa11y](https://pa11y.org): accessibility checks.
