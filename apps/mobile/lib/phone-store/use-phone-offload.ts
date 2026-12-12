import { useTimeout } from "@rakazo/chat-ui/hooks";
import { bestEffort } from "@rakazo/logging/best-effort";
import { useSyncExternalStore } from "react";
import type { MobileSnapshot } from "../api/mobile-types";
import { currentSavedChatsScope, savedChatTarget } from "../inbox/saved-chats";
import {
  getPhoneStorageEnabled,
  subscribePhoneStorage,
} from "../preferences/phone-storage-preference";
import { moveThreadToPhone } from "./phone-offload";
import { phoneSavedThrough } from "./phone-store";
import { latestSeq, snapshotIdle } from "./phone-store-model";

/** Long enough for a finished run's last events to land before the chat moves. */
const SETTLE_MS = 4_000;

/**
 * Moves the chat on screen to the phone once its run has finished and the phone lacks its
 * newest reply, while "Keep my data on this phone" is on.
 */
export function usePhoneOffload({
  botId,
  groupId,
  snap,
  showingSaved,
  readOnly,
  foreground,
}: {
  botId?: string;
  groupId?: string;
  snap: MobileSnapshot | null;
  showingSaved: boolean;
  readOnly: boolean;
  foreground: boolean;
}) {
  const enabled = useSyncExternalStore(
    subscribePhoneStorage,
    getPhoneStorageEnabled,
    getPhoneStorageEnabled,
  );
  const target = groupId ? { groupId } : botId ? { botId } : null;
  const scope = currentSavedChatsScope();
  const newest = snap?.messages.at(-1);
  const seq = snap ? latestSeq(snap.messages) : -1;
  const due =
    enabled &&
    foreground &&
    !readOnly &&
    !showingSaved &&
    target !== null &&
    scope !== null &&
    snap !== null &&
    savedChatTarget(snap) === savedChatTarget(target) &&
    newest?.role === "bot" &&
    snapshotIdle(snap) &&
    seq > phoneSavedThrough(scope, savedChatTarget(target));
  useTimeout(
    () => {
      if (!target || !scope) return;
      void bestEffort("Move chat to phone", moveThreadToPhone(scope, target));
    },
    due ? SETTLE_MS : null,
    `${savedChatTarget(target ?? {})}:${seq}`,
  );
}
