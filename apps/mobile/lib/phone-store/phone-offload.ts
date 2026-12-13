import { bestEffort } from "@rakazo/logging/best-effort";
import { rpc } from "../api/api";
import type { MobileMessage } from "../api/mobile-types";
import { ARTIFACT_DOWNLOAD_TIMEOUT_MS } from "../artifacts/artifacts";
import type { SavedChatsScope } from "../inbox/saved-chats";
import { savedChatTarget } from "../inbox/saved-chats";
import {
  newPhoneArchiveKey,
  readPhoneArchive,
  writePhoneArchive,
  writePhoneFile,
} from "./phone-store";
import type { PhoneFile, PhoneThreadArchive } from "./phone-store-model";
import { latestSeq, mergeMessages, mimeTypeForName, phoneFileName } from "./phone-store-model";

type Target = { botId: string } | { groupId: string };

/** Chats being moved to the phone now; one move per chat at a time. */
const moving = new Set<string>();

export function base64Size(contentBase64: string): number {
  const padding = contentBase64.endsWith("==") ? 2 : contentBase64.endsWith("=") ? 1 : 0;
  return Math.floor((contentBase64.length * 3) / 4) - padding;
}

/** Every message the server still holds for the chat, oldest first. */
async function serverMessages(
  target: Target,
): Promise<{ threadId: string; messages: MobileMessage[] }> {
  const first = await rpc("threads/get", target);
  let messages: MobileMessage[] = first.messages;
  let before = first.olderCursor;
  while (before !== null) {
    const page = await rpc("threads/messages", { ...target, before });
    if (page.messages.length === 0) break;
    messages = mergeMessages(page.messages, messages);
    before = page.olderCursor;
  }
  return { threadId: first.threadId, messages };
}

/**
 * Moves a finished chat to the phone: saves its messages and files here, checks the save, and
 * only then asks the server to remove its copies. Returns false when nothing was removed.
 */
export async function moveThreadToPhone(scope: SavedChatsScope, target: Target): Promise<boolean> {
  const key = savedChatTarget(target);
  if (moving.has(key)) return false;
  moving.add(key);
  try {
    const manifest = await rpc("threads/offloadManifest", target);
    if (!manifest.idle || manifest.lastSeq < 0) return false;
    const previous = readPhoneArchive(scope, key);
    const { threadId, messages } = await serverMessages(target);
    if (threadId !== manifest.threadId) return false;
    const files: PhoneFile[] = [...(previous?.threadId === threadId ? previous.files : [])];
    const has = (source: PhoneFile["source"], ref: string) =>
      files.some((file) => file.source === source && file.ref === ref);
    const savedArtifactIds: string[] = [];
    for (const artifact of manifest.artifacts) {
      if (has("artifact", artifact.id)) {
        savedArtifactIds.push(artifact.id);
        continue;
      }
      // A file that fails to download stays on the server; the rest still move.
      const download = await bestEffort(
        "Download chat file to phone",
        rpc(
          "artifacts/get",
          { ...target, artifactId: artifact.id },
          { timeoutMs: ARTIFACT_DOWNLOAD_TIMEOUT_MS },
        ),
      );
      if (!download) continue;
      const localName = phoneFileName("artifact", artifact.id, artifact.name);
      const size = base64Size(download.contentBase64);
      if (size !== artifact.size) continue;
      if (!writePhoneFile(scope, key, localName, download.contentBase64, size)) continue;
      files.push({
        source: "artifact",
        ref: artifact.id,
        name: artifact.name,
        mimeType: artifact.mimeType,
        size,
        localName,
      });
      savedArtifactIds.push(artifact.id);
    }
    const savedPaths: string[] = [];
    if ("botId" in target && manifest.workspace.available) {
      for (const entry of manifest.workspace.files) {
        const download = await bestEffort(
          "Download computer file to phone",
          rpc(
            "computer/downloadFile",
            { botId: target.botId, path: entry.path },
            { timeoutMs: ARTIFACT_DOWNLOAD_TIMEOUT_MS },
          ),
        );
        if (!download) continue;
        const name = entry.path.split("/").pop() || entry.path;
        const localName = phoneFileName("workspace", entry.path, name);
        const size = base64Size(download.contentBase64);
        if (size !== entry.size) continue;
        if (!writePhoneFile(scope, key, localName, download.contentBase64, size)) continue;
        const kept: PhoneFile = {
          source: "workspace",
          ref: entry.path,
          name,
          mimeType: mimeTypeForName(name),
          size,
          localName,
        };
        const index = files.findIndex(
          (file) => file.source === "workspace" && file.ref === entry.path,
        );
        if (index >= 0) files[index] = kept;
        else files.push(kept);
        savedPaths.push(entry.path);
      }
    }
    const all = mergeMessages(previous?.threadId === threadId ? previous.messages : [], messages);
    const throughSeq = latestSeq(messages);
    if (throughSeq < 0) return false;
    const archive: PhoneThreadArchive = {
      version: 1,
      key: newPhoneArchiveKey(scope, key),
      target: key,
      threadId,
      ...target,
      throughSeq,
      needsHydrate: true,
      savedAt: new Date().toISOString(),
      messages: all,
      files,
    };
    // Never ask the server to remove anything the phone has not confirmed it holds.
    if (!writePhoneArchive(scope, archive)) return false;
    try {
      await rpc("threads/offload", {
        ...target,
        throughSeq,
        artifactIds: savedArtifactIds,
        workspacePaths: savedPaths,
      });
    } catch (error) {
      // The server kept its copy, so the next run needs nothing sent back.
      writePhoneArchive(scope, { ...archive, needsHydrate: previous?.needsHydrate ?? false });
      throw error;
    }
    return true;
  } finally {
    moving.delete(key);
  }
}
