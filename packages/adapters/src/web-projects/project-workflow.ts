import { pollUntil } from "@rakazo/core";
import type { ElementEdit, SourceElement, WebProjectTemplateId } from "@rakazo/core/web-projects";
import {
  applyElementEdit,
  ElementEditError,
  instrumentJsxSource,
  listSourceElements,
  SOURCE_ID_ATTRIBUTE,
  stripSourceIds,
  WEB_PROJECT_DEV_PORT,
  webProjectTemplate,
} from "@rakazo/core/web-projects";
import { saveCheckpoint } from "./project-checkpoints.js";
import type { ProjectComputer } from "./project-computer.js";
import { outputTail } from "./project-computer.js";

const SOURCE_MAX_BYTES = 2_000_000;
const SOURCE_FILES_MAX = 500;
const SHORT_TIMEOUT_MS = 30_000;
const INSTALL_TIMEOUT_MS = 10 * 60_000;
const PREVIEW_WAIT_MS = 90_000;
const NEEDS_NODE =
  "Node.js 20 or newer is needed in this computer to build web projects. Install it, then try again.";

export class WebProjectError extends Error {}

async function runOrThrow(
  computer: ProjectComputer,
  script: string,
  args: string[],
  timeoutMs: number,
) {
  const result = await computer.run(script, args, timeoutMs);
  if (result.code !== 0) throw new WebProjectError(outputTail(result) || "The command failed.");
  return result.stdout;
}

/** Write the starter into an empty or missing folder and save it as the first checkpoint. */
export async function scaffoldWebProject(
  computer: ProjectComputer,
  dir: string,
  name: string,
  title: string,
  template?: WebProjectTemplateId,
) {
  const files = webProjectTemplate(name, title, template);
  await runOrThrow(
    computer,
    'if [ -d "$1" ] && [ -n "$(ls -A -- "$1")" ]; then echo "$1 is not empty. Pick a new folder." >&2; exit 3; fi; mkdir -p -- "$1"',
    [dir],
    SHORT_TIMEOUT_MS,
  );
  for (const [path, content] of Object.entries(files)) {
    await computer.writeFile(`${dir}/${path}`, new TextEncoder().encode(content));
  }
  const checkpoint = await saveCheckpoint(computer, dir, "Scaffold project");
  return { files: Object.keys(files), checkpoint };
}

const PREVIEW_SCRIPT = `set -u
cd -- "$1"
command -v npm >/dev/null || { echo "${NEEDS_NODE}" >&2; exit 3; }
[ -f package.json ] || { echo "There is no package.json in this folder." >&2; exit 4; }
mkdir -p .allora
if [ ! -d node_modules ] || [ package.json -nt node_modules/.package-lock.json ]; then
  npm install --no-audit --no-fund > .allora/install.log 2>&1 || { tail -c 3000 .allora/install.log >&2; exit 5; }
fi
if curl -s -o /dev/null "http://127.0.0.1:$2/"; then echo running; exit 0; fi
if grep -Eq '"dev"[[:space:]]*:[[:space:]]*"vite' package.json; then
  setsid nohup npm run dev -- --port "$2" --strictPort --host 0.0.0.0 > .allora/dev-server.log 2>&1 < /dev/null &
else
  PORT="$2" setsid nohup npm run dev > .allora/dev-server.log 2>&1 < /dev/null &
fi
echo started
`;

/**
 * Install dependencies when they changed, start the dev server in the background unless one
 * already answers on the port, and wait until it serves the page. The server keeps running for
 * the bot's browser and later verification; it hot-reloads edits.
 */
export async function startWebProjectPreview(
  computer: ProjectComputer,
  dir: string,
  port = WEB_PROJECT_DEV_PORT,
  signal?: AbortSignal,
) {
  const started = (
    await runOrThrow(computer, PREVIEW_SCRIPT, [dir, String(port)], INSTALL_TIMEOUT_MS)
  ).trim();
  const answered = await pollUntil(
    async () => {
      const probe = await computer.run(
        `curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$1/"`,
        [String(port)],
        SHORT_TIMEOUT_MS,
      );
      const status = Number(probe.stdout.trim());
      return probe.code === 0 && status > 0 ? status : undefined;
    },
    { intervalMs: 1_000, timeoutMs: PREVIEW_WAIT_MS, signal, onTimeout: () => undefined },
  );
  if (answered === undefined) {
    const log = await computer.run(
      'tail -c 3000 -- "$1/.allora/dev-server.log"',
      [dir],
      SHORT_TIMEOUT_MS,
    );
    throw new WebProjectError(
      `The dev server did not answer on port ${port}. Its log ends:\n${log.stdout.trim()}`,
    );
  }
  return {
    url: `http://localhost:${port}/`,
    status: answered,
    alreadyRunning: started === "running",
    log: `${dir}/.allora/dev-server.log`,
  };
}

/** JSX and TSX source files of the project, outside dependencies and build output. */
async function sourceFiles(computer: ProjectComputer, dir: string): Promise<string[]> {
  const stdout = await runOrThrow(
    computer,
    `cd -- "$1" && find . \\( -name node_modules -o -name .allora -o -name dist -o -name build -o -name .git \\) -prune -o -type f \\( -name '*.tsx' -o -name '*.jsx' \\) -print | head -n ${SOURCE_FILES_MAX}`,
    [dir],
    SHORT_TIMEOUT_MS,
  );
  return stdout
    .split("\n")
    .map((line) => line.trim().replace(/^\.\//, ""))
    .filter(Boolean);
}

async function readText(computer: ProjectComputer, path: string) {
  return new TextDecoder().decode(await computer.readFile(path, SOURCE_MAX_BYTES));
}

async function rewriteSources(
  computer: ProjectComputer,
  dir: string,
  change: (source: string, file: string) => string,
) {
  const changed: string[] = [];
  for (const file of await sourceFiles(computer, dir)) {
    const source = await readText(computer, `${dir}/${file}`);
    const next = change(source, file);
    if (next === source) continue;
    await computer.writeFile(`${dir}/${file}`, new TextEncoder().encode(next));
    changed.push(file);
  }
  return changed;
}

/** Give every element in the project's components a source id, so the preview maps to code. */
export async function instrumentWebProject(computer: ProjectComputer, dir: string) {
  await saveCheckpoint(computer, dir, "Before adding element ids");
  let added = 0;
  const files = await rewriteSources(computer, dir, (source, file) => {
    const result = instrumentJsxSource(source, file);
    added += result.added;
    return result.source;
  });
  return { files, added, attribute: SOURCE_ID_ATTRIBUTE };
}

/** Remove every source id, before the project ships. */
export async function stripWebProjectIds(computer: ProjectComputer, dir: string) {
  await saveCheckpoint(computer, dir, "Before removing element ids");
  const files = await rewriteSources(computer, dir, stripSourceIds);
  const checkpoint = await saveCheckpoint(computer, dir, "Remove element ids");
  return { files, checkpoint };
}

/** Elements whose text, classes or tag contain the query, with where they are in the code. */
export async function findWebProjectElements(
  computer: ProjectComputer,
  dir: string,
  query: string,
): Promise<(SourceElement & { file: string })[]> {
  const needle = query.toLowerCase();
  const found: (SourceElement & { file: string })[] = [];
  for (const file of await sourceFiles(computer, dir)) {
    const source = await readText(computer, `${dir}/${file}`);
    if (!source.includes(SOURCE_ID_ATTRIBUTE)) continue;
    for (const element of listSourceElements(source)) {
      const haystack = `${element.tag} ${element.classes} ${element.text}`.toLowerCase();
      if (haystack.includes(needle)) found.push({ ...element, file });
      if (found.length >= 20) return found;
    }
  }
  return found;
}

/**
 * Apply a visual edit to the one element with this source id, wherever it is in the project, and
 * save the result as a checkpoint so it can be undone.
 */
export async function editWebProjectElement(
  computer: ProjectComputer,
  dir: string,
  id: string,
  edit: ElementEdit,
) {
  if (!/^[a-z0-9]+-\d+$/.test(id)) throw new WebProjectError("That is not an element id.");
  const files = (
    await runOrThrow(
      computer,
      `cd -- "$1" && grep -rlF --include='*.tsx' --include='*.jsx' --exclude-dir=node_modules --exclude-dir=.allora -- "$2" . || true`,
      [dir, `${SOURCE_ID_ATTRIBUTE}="${id}"`],
      SHORT_TIMEOUT_MS,
    )
  )
    .split("\n")
    .map((line) => line.trim().replace(/^\.\//, ""))
    .filter(Boolean);
  if (files.length !== 1) {
    throw new WebProjectError(
      files.length === 0
        ? `No element has ${SOURCE_ID_ATTRIBUTE}="${id}". Add ids first, then find the element again.`
        : `The id ${id} appears in ${files.length} files: ${files.join(", ")}.`,
    );
  }
  const file = files[0]!;
  const source = await readText(computer, `${dir}/${file}`);
  let next: string;
  try {
    next = applyElementEdit(source, id, edit);
  } catch (error) {
    if (error instanceof ElementEditError) throw new WebProjectError(error.message);
    throw error;
  }
  await computer.writeFile(`${dir}/${file}`, new TextEncoder().encode(next));
  const checkpoint = await saveCheckpoint(computer, dir, `Visual edit of ${id} in ${file}`);
  const line = source.slice(0, source.indexOf(`${SOURCE_ID_ATTRIBUTE}="${id}"`)).split("\n").length;
  return { file, line, checkpoint };
}
