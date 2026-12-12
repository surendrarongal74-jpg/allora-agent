// Project folders, files, commands and live previews inside a user's workspace.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { freePort, sh, tail } from "./proc.mjs";
import { previewBlock, publicUrl } from "./public-url.mjs";

/** Resolves a path inside the user's workspace; anything that escapes it is refused. */
export function projectPath(user, path = ".") {
  const full = resolve(user.work, path);
  if (full !== user.work && !full.startsWith(`${user.work}/`))
    throw new Error("The path must stay inside your workspace.");
  return full;
}

export function slug(value, fallback = "project") {
  const text = String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return text || fallback;
}

const SKIP = new Set(["node_modules", ".git", "android", "ios", "dist", ".next", ".expo"]);

function listTree(root, dir, depth, out) {
  if (out.length > 400) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = join(dir, entry.name);
    out.push(`${relative(root, full)}${entry.isDirectory() ? "/" : ""}`);
    if (entry.isDirectory() && depth > 0) listTree(root, full, depth - 1, out);
  }
}

// Live dev servers, keyed by project folder.
const previews = new Map();

function detectDevCommand(dir, port) {
  const pkg = existsSync(join(dir, "package.json"))
    ? JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))
    : null;
  const deps = { ...pkg?.dependencies, ...pkg?.devDependencies };
  if (deps.next) return `npx next dev -H 0.0.0.0 -p ${port}`;
  if (deps.vite) return `npx vite --host 0.0.0.0 --port ${port} --strictPort`;
  if (deps.expo) return `CI=1 npx expo start --web --port ${port}`;
  if (pkg?.scripts?.dev) return `PORT=${port} HOST=0.0.0.0 npm run dev`;
  return `npx --yes serve -l ${port} .`;
}

async function waitForPort(port, ms = 90_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(3000) });
      if (response.status < 500) return true;
    } catch {}
    await new Promise((done) => setTimeout(done, 1000));
  }
  return false;
}

export async function startPreview(user, folder, command) {
  const dir = projectPath(user, folder);
  if (!existsSync(dir)) throw new Error(`No project at ${folder}.`);
  stopPreview(dir);
  const port = await freePort(4100);
  const cmd = command ? command.replaceAll("{port}", String(port)) : detectDevCommand(dir, port);
  const log = join(user.dir, `preview-${port}.log`);
  const child = spawn("bash", ["-lc", `${cmd} > '${log}' 2>&1`], {
    cwd: dir,
    env: { ...process.env, PORT: String(port), BROWSER: "none" },
    detached: true,
    stdio: "ignore",
  });
  child.unref();
  previews.set(dir, { pid: child.pid, port, user: user.id, folder });
  const up = await waitForPort(port);
  const url = await publicUrl(port);
  const logText = existsSync(log) ? readFileSync(log, "utf8") : "";
  return {
    folder,
    port,
    url,
    ready: up,
    ...(up ? {} : { log: tail(logText, 2000) }),
    show_in_chat: previewBlock(url),
    note: "Put show_in_chat in your reply exactly as given; the chat shows the running site inline. It updates live as files change.",
  };
}

export function stopPreview(dir) {
  const running = previews.get(dir);
  if (!running) return false;
  try {
    process.kill(-running.pid, "SIGTERM");
  } catch {
    try {
      process.kill(running.pid, "SIGTERM");
    } catch {}
  }
  previews.delete(dir);
  return true;
}

export const projectTools = [
  {
    name: "project_list",
    description:
      "List your workspace projects, or the files of one project (folder), skipping node_modules and build output.",
    inputSchema: { type: "object", properties: { folder: { type: "string" } } },
    async handler(user, { folder }) {
      const root = projectPath(user, folder || ".");
      const out = [];
      listTree(root, root, folder ? 4 : 0, out);
      return { folder: folder || ".", entries: out };
    },
  },
  {
    name: "project_read_file",
    description: "Read a text file from a workspace project (path relative to the workspace).",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
    },
    async handler(user, { path }) {
      const full = projectPath(user, path);
      if (statSync(full).size > 400_000) throw new Error("File is larger than 400 KB.");
      return { path, content: readFileSync(full, "utf8") };
    },
  },
  {
    name: "project_write_file",
    description:
      "Create or overwrite a text file in a workspace project (path relative to the workspace). A running preview reloads by itself.",
    inputSchema: {
      type: "object",
      properties: { path: { type: "string" }, content: { type: "string" } },
      required: ["path", "content"],
    },
    async handler(user, { path, content }) {
      const full = projectPath(user, path);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, content);
      return { path, bytes: Buffer.byteLength(content) };
    },
  },
  {
    name: "project_exec",
    description:
      "Run a shell command in a workspace project folder on the build server (Node LTS, pnpm, npm, git, gh, Expo/EAS, Android SDK, JDK 17, Gradle, Vercel, Netlify and Wrangler CLIs are installed). Stops after timeout_seconds (default 300, max 900); use build_apk for long Android builds.",
    inputSchema: {
      type: "object",
      properties: {
        folder: { type: "string" },
        command: { type: "string" },
        timeout_seconds: { type: "number", minimum: 5, maximum: 900 },
      },
      required: ["command"],
    },
    async handler(user, { folder, command, timeout_seconds }) {
      const cwd = projectPath(user, folder || ".");
      try {
        const output = await sh(command, { cwd, timeoutMs: Math.min(timeout_seconds || 300, 900) * 1000 });
        return { ok: true, output: tail(output, 8000) };
      } catch (error) {
        return { ok: false, output: tail(String(error.message), 8000) };
      }
    },
  },
  {
    name: "start_preview",
    description:
      "Start (or restart) a live dev server for a workspace project and get a public preview URL plus a show_in_chat block that the chat renders inline as a live preview. Detects Vite, Next.js, Expo web or a static folder; pass command with {port} to override.",
    inputSchema: {
      type: "object",
      properties: { folder: { type: "string" }, command: { type: "string" } },
      required: ["folder"],
    },
    handler: (user, { folder, command }) => startPreview(user, folder, command),
  },
  {
    name: "stop_preview",
    description: "Stop a project's live preview.",
    inputSchema: { type: "object", properties: { folder: { type: "string" } }, required: ["folder"] },
    async handler(user, { folder }) {
      return { stopped: stopPreview(projectPath(user, folder)) };
    },
  },
];
