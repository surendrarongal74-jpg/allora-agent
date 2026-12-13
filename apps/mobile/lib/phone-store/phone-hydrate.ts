import type { rpc } from "../api/api";
import { ARTIFACT_DOWNLOAD_TIMEOUT_MS } from "../artifacts/artifacts";
import { currentSavedChatsScope, savedChatTarget } from "../inbox/saved-chats";
import { readPhoneArchive, readPhoneFileBase64, writePhoneArchive } from "./phone-store";
import { filesForMessage, HYDRATE_MAX_FILES, hydrateMessages } from "./phone-store-model";

/** Keys of restored files in a send attempt's artifact map, apart from the user's attachments. */
const RESTORED = "phone:";

/**
 * Before the first message to a chat whose server copy moved to the phone: sends the recent
 * conversation back for the run to read, and uploads the kept files the message needs. Returns
 * the uploaded files' ids to attach; a retried send reuses those it already uploaded.
 */
export async function restoreThreadForSend(
  target: { botId: string } | { groupId: string },
  text: string,
  attempt: { clientNonce: string; artifactIds: Map<string, string> },
  room: number,
  request: typeof rpc,
): Promise<string[]> {
  const already = [...attempt.artifactIds]
    .filter(([key]) => key.startsWith(RESTORED))
    .map(([, id]) => id);
  const scope = currentSavedChatsScope();
  if (!scope) return already;
  const key = savedChatTarget(target);
  const archive = readPhoneArchive(scope, key);
  if (!archive?.needsHydrate) return already;
  const messages = hydrateMessages(archive);
  if (messages.length > 0) await request("threads/hydrate", { ...target, messages });
  const wanted = filesForMessage(archive, text).slice(0, Math.min(room, HYDRATE_MAX_FILES));
  for (const [index, file] of wanted.entries()) {
    const slot = `${RESTORED}${file.localName}`;
    if (attempt.artifactIds.has(slot)) continue;
    const contentBase64 = readPhoneFileBase64(scope, key, file);
    if (!contentBase64) continue;
    const created = await request(
      "artifacts/create",
      {
        ...target,
        name: file.name,
        mimeType: file.mimeType,
        contentBase64,
        clientNonce: `${attempt.clientNonce}:${RESTORED}${index}`,
      },
      { timeoutMs: ARTIFACT_DOWNLOAD_TIMEOUT_MS },
    );
    attempt.artifactIds.set(slot, created.id);
  }
  writePhoneArchive(scope, { ...archive, needsHydrate: false });
  return [...attempt.artifactIds].filter(([slot]) => slot.startsWith(RESTORED)).map(([, id]) => id);
}
