import type { SandboxProvider } from "@rakazo/adapter-kit";
import { createAdapterContext } from "@rakazo/adapter-kit";
import {
  displayBotWorkspacePath,
  MAX_COMPACTED_SUMMARY_CHARS,
  resolveBotWorkspacePath,
  wakeableComputerRef,
} from "@rakazo/adapters";
import type { Actor, RpcInput, ThreadOffloadManifest } from "@rakazo/contracts";
import {
  STEP_SCREENSHOT_MIME_TYPES,
  THREAD_OFFLOAD_MAX_FILES,
  threadWorkspaceFolder,
} from "@rakazo/contracts";
import {
  conversationRunsWhere,
  offloadThreadMessages,
  parseComputerMode,
  restoreThreadContext,
  threadHasActiveWork,
} from "@rakazo/db";
import { bestEffort } from "@rakazo/logging";
import { deleteArtifactFamily } from "../content/artifacts.js";
import type { RouterDeps } from "../router.js";
import type { ThreadTarget } from "./thread-target.js";

type OffloadDeps = Pick<RouterDeps, "prisma" | "artifacts" | "sandbox">;

/** Folders deeper than this inside a chat's folder are not walked. */
const MAX_FOLDER_DEPTH = 6;

/** Every artifact id a message's blocks point at, wherever in the blocks it sits. */
function collectArtifactIds(value: unknown, into: Set<string>) {
  if (Array.isArray(value)) {
    for (const item of value) collectArtifactIds(item, into);
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, entry] of Object.entries(value)) {
    if (key === "artifactId" && typeof entry === "string") into.add(entry);
    else collectArtifactIds(entry, into);
  }
}

/** The chat's files: those its runs made and those its messages carry. */
async function threadArtifacts(deps: OffloadDeps, actor: Actor, threadId: string) {
  const [runs, messages] = await Promise.all([
    deps.prisma.run.findMany({ where: conversationRunsWhere(threadId), select: { id: true } }),
    deps.prisma.message.findMany({ where: { threadId }, select: { blocks: true } }),
  ]);
  const referenced = new Set<string>();
  for (const message of messages) collectArtifactIds(message.blocks, referenced);
  return deps.prisma.artifact.findMany({
    where: {
      spaceId: actor.spaceId,
      mimeType: { notIn: STEP_SCREENSHOT_MIME_TYPES },
      OR: [{ runId: { in: runs.map((run) => run.id) } }, { id: { in: [...referenced] } }],
    },
    orderBy: { createdAt: "asc" },
    take: THREAD_OFFLOAD_MAX_FILES,
    select: { id: true, name: true, mimeType: true, size: true },
  });
}

/** The running computer of a bot chat, with what it takes to reach its chat folder. */
async function threadComputer(deps: OffloadDeps, target: ThreadTarget) {
  if (target.kind !== "bot") return null;
  const computer = target.bot.computer;
  if (computer?.state !== "running" || !computer.providerRef) return null;
  const mode = parseComputerMode(computer.scope);
  const folder = threadWorkspaceFolder(target.threadId);
  return {
    ref: await wakeableComputerRef(deps.prisma, computer),
    mode,
    folder,
    storedFolder: resolveBotWorkspacePath(mode, target.botId, folder),
  };
}

async function listThreadFolder(
  sandbox: SandboxProvider,
  computer: NonNullable<Awaited<ReturnType<typeof threadComputer>>>,
  botId: string,
  actor: Actor,
) {
  const context = createAdapterContext(actor, botId, "thread-offload");
  const files: Array<{ path: string; size: number }> = [];
  let level = [computer.storedFolder];
  for (let depth = 0; depth < MAX_FOLDER_DEPTH && level.length > 0; depth += 1) {
    const next: string[] = [];
    for (const folder of level) {
      // A chat that never used the computer has no folder to list.
      const entries =
        (await bestEffort(
          `list chat folder ${folder}`,
          sandbox.listFiles(computer.ref, folder, context),
        )) ?? [];
      for (const entry of entries) {
        if (entry.kind === "dir") next.push(entry.path);
        else
          files.push({
            path: displayBotWorkspacePath(computer.mode, botId, computer.folder, entry.path),
            size: entry.size,
          });
        if (files.length >= THREAD_OFFLOAD_MAX_FILES) return { files, complete: false };
      }
    }
    level = next;
  }
  return { files, complete: level.length === 0 };
}

export async function threadOffloadManifest(
  deps: OffloadDeps,
  actor: Actor,
  target: ThreadTarget,
): Promise<ThreadOffloadManifest> {
  const [idle, last, artifacts, computer] = await Promise.all([
    threadHasActiveWork(deps.prisma, target.threadId).then((busy) => !busy),
    deps.prisma.message.findFirst({
      where: { threadId: target.threadId },
      orderBy: { seq: "desc" },
      select: { seq: true },
    }),
    threadArtifacts(deps, actor, target.threadId),
    threadComputer(deps, target),
  ]);
  const listed =
    computer && target.kind === "bot"
      ? await listThreadFolder(deps.sandbox, computer, target.botId, actor)
      : null;
  return {
    threadId: target.threadId,
    idle,
    lastSeq: last?.seq ?? -1,
    artifacts,
    workspace: {
      folder: threadWorkspaceFolder(target.threadId),
      // A folder too large to list whole is left on the computer.
      available: Boolean(listed?.complete),
      files: listed?.complete ? listed.files : [],
    },
  };
}

/** Removes what the phone saved. Each part is checked against what the server holds now. */
export async function offloadThread(
  deps: OffloadDeps,
  actor: Actor,
  target: ThreadTarget,
  input: Pick<RpcInput<"threads/offload">, "throughSeq" | "artifactIds" | "workspacePaths">,
) {
  const owned = new Set((await threadArtifacts(deps, actor, target.threadId)).map((row) => row.id));
  // Messages first: it refuses while the chat works, before anything else is touched.
  const messagesRemoved = await offloadThreadMessages(
    deps.prisma,
    target.threadId,
    input.throughSeq,
  );
  let artifactsRemoved = 0;
  for (const artifactId of new Set(input.artifactIds)) {
    if (!owned.has(artifactId)) continue;
    const removed = await bestEffort(
      `offload artifact ${artifactId}`,
      deleteArtifactFamily(deps, actor, { familyId: artifactId }),
    );
    if (removed) artifactsRemoved += 1;
  }
  let workspaceRemoved = false;
  const computer = await threadComputer(deps, target);
  if (computer && target.kind === "bot" && input.workspacePaths.length > 0) {
    const listed = await listThreadFolder(deps.sandbox, computer, target.botId, actor);
    const saved = new Set(input.workspacePaths);
    // A file the phone did not save (one written after its copy) keeps the folder.
    if (listed.complete && listed.files.every((file) => saved.has(file.path))) {
      const context = createAdapterContext(actor, target.botId, "thread-offload");
      let exit: number | undefined;
      for await (const event of deps.sandbox.execute(
        computer.ref,
        { argv: ["rm", "-rf", "--", computer.storedFolder], cwd: ".", timeoutMs: 60_000 },
        context,
      )) {
        if (event.type === "exit") exit = event.code;
      }
      workspaceRemoved = exit === 0;
    }
  }
  return { ok: true as const, messagesRemoved, artifactsRemoved, workspaceRemoved };
}

/** Writes the phone's recent messages as the chat's context for its next run. */
export async function hydrateThread(
  deps: Pick<RouterDeps, "prisma">,
  target: ThreadTarget,
  input: Pick<RpcInput<"threads/hydrate">, "messages">,
) {
  const lines = input.messages.map((message) => {
    const who = message.speaker?.trim() || (message.role === "user" ? "User" : "Assistant");
    return `${who}: ${message.text.trim()}`;
  });
  // Keep the newest lines when they do not all fit.
  let summary = "";
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const candidate = summary ? `${lines[index]}\n\n${summary}` : lines[index]!;
    if (candidate.length > MAX_COMPACTED_SUMMARY_CHARS) break;
    summary = candidate;
  }
  if (summary) await restoreThreadContext(deps.prisma, target.threadId, summary);
  return { ok: true as const };
}
