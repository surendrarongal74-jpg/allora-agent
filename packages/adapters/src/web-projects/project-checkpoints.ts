import type { ProjectComputer } from "./project-computer.js";
import { outputTail } from "./project-computer.js";

/**
 * Versioned project states. Every change the agent makes can be saved as a checkpoint and any
 * checkpoint restored; a restore is itself a new checkpoint, so it can be undone too. History
 * lives in its own repository inside the project's `.allora` folder, apart from any repository
 * the project already has, and leaves out dependencies and build output.
 */

export type Checkpoint = { id: string; at: string; message: string };

const CHECKPOINT_ID = /^[0-9a-f]{7,40}$/;
const HISTORY_SHOWN = 30;
const DIFF_MAX_CHARS = 20_000;
const SCRIPT_TIMEOUT_MS = 60_000;

const PRELUDE = `set -eu
cd -- "$1"
export GIT_DIR="$PWD/.allora/checkpoints.git" GIT_WORK_TREE="$PWD"
export GIT_AUTHOR_NAME=ALLORA GIT_AUTHOR_EMAIL=checkpoints@allora.invalid
export GIT_COMMITTER_NAME=ALLORA GIT_COMMITTER_EMAIL=checkpoints@allora.invalid
command -v git >/dev/null || { echo "git is not installed in this computer" >&2; exit 3; }
if [ ! -d "$GIT_DIR" ]; then
  mkdir -p .allora
  git init -q
  git config core.autocrlf false
  printf '%s\\n' .allora/ node_modules/ dist/ build/ .next/ .turbo/ coverage/ > "$GIT_DIR/info/exclude"
fi
save() {
  git add -A
  if ! git rev-parse -q --verify HEAD >/dev/null; then
    git commit -q --no-verify --allow-empty -m "$1"
  elif ! git diff --cached --quiet; then
    git commit -q --no-verify -m "$1"
  fi
}
`;

export const CHECKPOINT_SCRIPTS = {
  save: `${PRELUDE}save "$2"\ngit rev-parse --short=12 HEAD\n`,
  list: `${PRELUDE}git rev-parse -q --verify HEAD >/dev/null || exit 0\ngit log -n ${HISTORY_SHOWN} --abbrev=12 --format='%h%x09%ct%x09%s'\n`,
  diff: `${PRELUDE}git add -A\ngit diff --cached --stat "$2"\necho\ngit diff --cached "$2"\n`,
  restore: `${PRELUDE}git rev-parse -q --verify "$2^{commit}" >/dev/null || { echo "no checkpoint $2" >&2; exit 4; }
save "Before restoring $2"
git read-tree -u --reset "$2"
git commit -q --no-verify --allow-empty -m "Restore $2"
git rev-parse --short=12 HEAD
`,
} as const;

/** `git log` lines of id, unix time and subject, separated by tabs. */
export function parseCheckpointLog(output: string): Checkpoint[] {
  return output
    .split("\n")
    .map((line) => line.split("\t"))
    .filter(([id, seconds]) => CHECKPOINT_ID.test(id ?? "") && /^\d+$/.test(seconds ?? ""))
    .map(([id, seconds, ...message]) => ({
      id: id!,
      at: new Date(Number(seconds) * 1000).toISOString(),
      message: message.join("\t"),
    }));
}

async function runCheckpointScript(
  computer: ProjectComputer,
  script: string,
  args: string[],
): Promise<string> {
  const result = await computer.run(script, args, SCRIPT_TIMEOUT_MS);
  if (result.code !== 0) throw new Error(outputTail(result, 1_000) || "checkpoint command failed");
  return result.stdout;
}

function checkpointId(value: string): string {
  if (!CHECKPOINT_ID.test(value)) throw new Error("A checkpoint id is the hex id history lists.");
  return value;
}

export async function saveCheckpoint(computer: ProjectComputer, dir: string, message: string) {
  const subject = message.replace(/\s+/g, " ").trim().slice(0, 200) || "Checkpoint";
  return (await runCheckpointScript(computer, CHECKPOINT_SCRIPTS.save, [dir, subject])).trim();
}

export async function listCheckpoints(computer: ProjectComputer, dir: string) {
  return parseCheckpointLog(await runCheckpointScript(computer, CHECKPOINT_SCRIPTS.list, [dir]));
}

/** What changed between a checkpoint and the project as it is now. */
export async function diffCheckpoint(computer: ProjectComputer, dir: string, id: string) {
  const output = await runCheckpointScript(computer, CHECKPOINT_SCRIPTS.diff, [
    dir,
    checkpointId(id),
  ]);
  return output.length > DIFF_MAX_CHARS
    ? `${output.slice(0, DIFF_MAX_CHARS)}\n[diff cut at ${DIFF_MAX_CHARS} characters]`
    : output;
}

/** Put the project back as it was at a checkpoint, saving the current state first. */
export async function restoreCheckpoint(computer: ProjectComputer, dir: string, id: string) {
  return (
    await runCheckpointScript(computer, CHECKPOINT_SCRIPTS.restore, [dir, checkpointId(id)])
  ).trim();
}
