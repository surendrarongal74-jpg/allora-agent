import type { RpcInput } from "@rakazo/contracts";
import { THREAD_HYDRATE_MAX_MESSAGES, THREAD_HYDRATE_MAX_TEXT } from "@rakazo/contracts";
import { ACTIVE_RUN_STATUSES } from "@rakazo/core";
import type { MobileMessage, MobileSnapshot } from "../api/mobile-types";

/** A file the phone keeps for a chat: one the chat carried, or one from the chat's computer folder. */
export type PhoneFile = {
  source: "artifact" | "workspace";
  /** The artifact id, or the file's path in the bot's workspace. */
  ref: string;
  name: string;
  mimeType: string;
  size: number;
  /** The file's name inside the chat's folder on the phone. */
  localName: string;
};

/** One chat as the phone keeps it once the server copy may be gone. */
export type PhoneThreadArchive = {
  version: 1;
  key: string;
  target: string;
  threadId: string;
  botId?: string;
  groupId?: string;
  /** The newest message the phone holds; the server removed everything up to it. */
  throughSeq: number;
  /** The server removed its copy, so the next run needs the context sent back first. */
  needsHydrate: boolean;
  savedAt: string;
  messages: MobileMessage[];
  files: PhoneFile[];
};

const ACTIVE = new Set<string>(ACTIVE_RUN_STATUSES);

/** True when nothing in the chat on screen is working or waiting, so its run has finished. */
export function snapshotIdle(snap: Pick<MobileSnapshot, "run" | "activeRuns">): boolean {
  if (snap.activeRuns?.some((run) => ACTIVE.has(run.status))) return false;
  return !snap.run || !ACTIVE.has(snap.run.status);
}

export function latestSeq(messages: readonly MobileMessage[]): number {
  let latest = -1;
  for (const message of messages) if ((message.seq ?? -1) > latest) latest = message.seq ?? -1;
  return latest;
}

/** Messages of both lists, one per id, the later list winning, in seq order. */
export function mergeMessages(
  kept: readonly MobileMessage[],
  fresh: readonly MobileMessage[],
): MobileMessage[] {
  const byId = new Map<string, MobileMessage>();
  for (const message of kept) byId.set(message.id, message);
  for (const message of fresh) byId.set(message.id, message);
  return [...byId.values()].sort(
    (left, right) => (left.seq ?? Number.MAX_SAFE_INTEGER) - (right.seq ?? Number.MAX_SAFE_INTEGER),
  );
}

/**
 * The server's snapshot with the messages only the phone still holds put back in front of it.
 * The server keeps nothing older than them, so there is no older page to load.
 */
export function withPhoneMessages(
  snapshot: MobileSnapshot,
  archive: PhoneThreadArchive | null,
): MobileSnapshot {
  if (!archive || archive.threadId !== snapshot.threadId) return snapshot;
  const firstOnServer = snapshot.messages.reduce(
    (first, message) => Math.min(first, message.seq ?? Number.MAX_SAFE_INTEGER),
    Number.MAX_SAFE_INTEGER,
  );
  const missing = archive.messages.filter(
    (message) => (message.seq ?? -1) < firstOnServer && (message.seq ?? -1) <= archive.throughSeq,
  );
  if (missing.length === 0) return snapshot;
  return {
    ...snapshot,
    messages: mergeMessages(missing, snapshot.messages),
    olderCursor: snapshot.olderCursor ?? null,
  };
}

/** The chat as the phone holds it, for when the server has nothing to show. */
export function archiveSnapshot(archive: PhoneThreadArchive): MobileSnapshot {
  return {
    threadId: archive.threadId,
    ...(archive.botId ? { botId: archive.botId } : {}),
    ...(archive.groupId ? { groupId: archive.groupId } : {}),
    messages: archive.messages,
    olderCursor: null,
    run: null,
  };
}

function messageText(message: MobileMessage): string {
  return message.blocks
    .flatMap((block) => (block.kind === "text" ? [block.text] : []))
    .join("\n")
    .trim();
}

/** The recent conversation the next run reads in place of the messages the server removed. */
export function hydrateMessages(
  archive: PhoneThreadArchive,
): RpcInput<"threads/hydrate">["messages"] {
  const lines: RpcInput<"threads/hydrate">["messages"] = [];
  for (const message of archive.messages) {
    if (message.role !== "user" && message.role !== "bot") continue;
    const text = messageText(message);
    if (!text) continue;
    lines.push({
      role: message.role === "user" ? "user" : "assistant",
      ...(message.author?.name ? { speaker: message.author.name.slice(0, 200) } : {}),
      text: text.length > THREAD_HYDRATE_MAX_TEXT ? text.slice(-THREAD_HYDRATE_MAX_TEXT) : text,
    });
  }
  return lines.slice(-THREAD_HYDRATE_MAX_MESSAGES);
}

/** Most files sent back with one message, so a run only gets what it needs. */
export const HYDRATE_MAX_FILES = 5;

/**
 * The kept files a new message needs: those it names, else the chat's computer files when the
 * message continues work on them. Nothing when it names none and the chat made no files.
 */
export function filesForMessage(archive: PhoneThreadArchive, text: string): PhoneFile[] {
  const lower = text.toLowerCase();
  const named = archive.files.filter((file) => {
    const name = file.name.toLowerCase();
    return name.length > 0 && lower.includes(name);
  });
  if (named.length > 0) return named.slice(0, HYDRATE_MAX_FILES);
  return archive.files.filter((file) => file.source === "workspace").slice(0, HYDRATE_MAX_FILES);
}

/** A name for a kept file that is safe in a folder and unique within the chat. */
export function phoneFileName(source: PhoneFile["source"], ref: string, name: string): string {
  const safe = name.replace(/[^\w.-]+/g, "_").slice(-80) || "file";
  let hash = 0;
  for (const char of `${source}:${ref}`) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `${source[0]}-${hash.toString(36)}-${safe}`;
}

/** A best guess at a workspace file's type from its name, for opening it later. */
export function mimeTypeForName(name: string): string {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  const known: Record<string, string> = {
    txt: "text/plain",
    md: "text/markdown",
    json: "application/json",
    csv: "text/csv",
    html: "text/html",
    pdf: "application/pdf",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    zip: "application/zip",
  };
  return known[extension] ?? "application/octet-stream";
}
