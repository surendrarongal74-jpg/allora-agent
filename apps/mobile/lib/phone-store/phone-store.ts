import { Directory, File, Paths } from "expo-file-system";
import type { SavedChatsScope } from "../inbox/saved-chats";
import { currentSavedChatsScope } from "../inbox/saved-chats";
import { onConversationCleared } from "../thread/conversation-cleared";
import { setKeptPreviewReader } from "./kept-preview";
import type { PhoneFile, PhoneThreadArchive } from "./phone-store-model";

/** Kept in documents, not the cache: the phone's copy may be the only one left. */
const ROOT = "phone-store-v1";

function scopeKey(scope: SavedChatsScope, target: string): string {
  return JSON.stringify([scope.namespace, scope.apiBase, scope.userId, scope.spaceId, target]);
}

function scopeFolder(scope: SavedChatsScope): Directory {
  return new Directory(
    Paths.document,
    ROOT,
    scope.namespace,
    encodeURIComponent(scope.apiBase),
    `user-${encodeURIComponent(scope.userId)}`,
    `space-${encodeURIComponent(scope.spaceId)}`,
  );
}

function chatFolder(scope: SavedChatsScope, target: string): Directory {
  return new Directory(scopeFolder(scope), encodeURIComponent(target));
}

function archiveFile(scope: SavedChatsScope, target: string): File {
  return new File(chatFolder(scope, target), "thread.json");
}

/** Last message previews of kept chats, for the chat list when the server holds none. */
const previews = new Map<string, Map<string, string>>();

function previewKey(scope: SavedChatsScope) {
  return scopeKey(scope, "");
}

/** The newest seq each kept chat holds, so a screen can check it without reading the file. */
const savedThrough = new Map<string, number>();

export function phoneSavedThrough(scope: SavedChatsScope, target: string): number {
  const key = scopeKey(scope, target);
  const known = savedThrough.get(key);
  if (known !== undefined) return known;
  const seq = readPhoneArchive(scope, target)?.throughSeq ?? -1;
  savedThrough.set(key, seq);
  return seq;
}

export function readPhoneArchive(
  scope: SavedChatsScope,
  target: string,
): PhoneThreadArchive | null {
  try {
    const file = archiveFile(scope, target);
    if (!file.exists) return null;
    const data = JSON.parse(file.textSync()) as PhoneThreadArchive;
    if (
      data?.version !== 1 ||
      data.key !== scopeKey(scope, target) ||
      data.target !== target ||
      !Array.isArray(data.messages) ||
      !Array.isArray(data.files)
    )
      return null;
    return data;
  } catch {
    return null;
  }
}

/** Writes the chat's archive, then reads it back: true only when the phone holds it whole. */
export function writePhoneArchive(scope: SavedChatsScope, archive: PhoneThreadArchive): boolean {
  const folder = chatFolder(scope, archive.target);
  folder.create({ intermediates: true, idempotent: true });
  const file = archiveFile(scope, archive.target);
  const stored = { ...archive, key: scopeKey(scope, archive.target) };
  file.create({ overwrite: true });
  file.writeSync(JSON.stringify(stored));
  const back = readPhoneArchive(scope, archive.target);
  const saved =
    back !== null &&
    back.threadId === archive.threadId &&
    back.messages.length === archive.messages.length &&
    back.throughSeq === archive.throughSeq &&
    back.files.length === archive.files.length;
  if (saved) {
    rememberPreview(scope, archive);
    savedThrough.set(scopeKey(scope, archive.target), archive.throughSeq);
  }
  return saved;
}

export function newPhoneArchiveKey(scope: SavedChatsScope, target: string): string {
  return scopeKey(scope, target);
}

/** Writes one kept file from base64 and checks it landed at its size. */
export function writePhoneFile(
  scope: SavedChatsScope,
  target: string,
  localName: string,
  contentBase64: string,
  expectedSize: number,
): boolean {
  const folder = new Directory(chatFolder(scope, target), "files");
  folder.create({ intermediates: true, idempotent: true });
  const file = new File(folder, localName);
  file.create({ overwrite: true });
  file.writeSync(contentBase64, { encoding: "base64" });
  return file.exists && file.size === expectedSize;
}

export function phoneFile(scope: SavedChatsScope, target: string, kept: PhoneFile): File {
  return new File(chatFolder(scope, target), "files", kept.localName);
}

export function readPhoneFileBase64(
  scope: SavedChatsScope,
  target: string,
  kept: PhoneFile,
): string | null {
  const file = phoneFile(scope, target, kept);
  return file.exists ? file.base64Sync() : null;
}

function lastPreview(archive: PhoneThreadArchive): string {
  for (let index = archive.messages.length - 1; index >= 0; index -= 1) {
    const message = archive.messages[index]!;
    const text = message.blocks
      .flatMap((block) => (block.kind === "text" ? [block.text] : []))
      .join(" ")
      .trim();
    if (text) return text.slice(0, 200);
  }
  return "";
}

function rememberPreview(scope: SavedChatsScope, archive: PhoneThreadArchive) {
  const key = previewKey(scope);
  const known = previews.get(key) ?? new Map<string, string>();
  known.set(archive.target, lastPreview(archive));
  previews.set(key, known);
}

/** The kept chat's last message, read from disk once per Space and launch. */
export function phonePreview(scope: SavedChatsScope | null, target: string): string | undefined {
  if (!scope) return undefined;
  const key = previewKey(scope);
  let known = previews.get(key);
  if (!known) {
    known = new Map();
    previews.set(key, known);
    try {
      const folder = scopeFolder(scope);
      if (folder.exists) {
        for (const entry of folder.list()) {
          if (!(entry instanceof Directory)) continue;
          const chat = decodeURIComponent(entry.name);
          const archive = readPhoneArchive(scope, chat);
          if (archive) known.set(chat, lastPreview(archive));
        }
      }
    } catch {}
  }
  return known.get(target) || undefined;
}

/** A cleared chat leaves nothing behind on the phone either, in any Space or account. */
function forgetPhoneArchive(target: string) {
  const name = encodeURIComponent(target);
  const remove = (directory: Directory) => {
    for (const entry of directory.list()) {
      if (!(entry instanceof Directory)) continue;
      if (entry.name === name && new File(entry, "thread.json").exists) entry.delete();
      else remove(entry);
    }
  };
  try {
    const root = new Directory(Paths.document, ROOT);
    if (root.exists) remove(root);
  } catch {}
  for (const known of previews.values()) known.delete(target);
  for (const key of savedThrough.keys())
    if (key.endsWith(`${JSON.stringify(target)}]`)) savedThrough.delete(key);
}

onConversationCleared((botId) => forgetPhoneArchive(`bot:${botId}`));

/** The phone's own copy of a file a kept chat carried, once the server's may be gone. */
export function keptArtifactFile(
  scope: SavedChatsScope | null,
  target: { botId: string } | { groupId: string },
  artifactId: string,
): File | null {
  if (!scope) return null;
  const chat = "botId" in target ? `bot:${target.botId}` : `group:${target.groupId}`;
  const archive = readPhoneArchive(scope, chat);
  const kept = archive?.files.find((file) => file.source === "artifact" && file.ref === artifactId);
  if (!kept) return null;
  const file = phoneFile(scope, chat, kept);
  return file.exists ? file : null;
}

setKeptPreviewReader((target) => phonePreview(currentSavedChatsScope(), target));
