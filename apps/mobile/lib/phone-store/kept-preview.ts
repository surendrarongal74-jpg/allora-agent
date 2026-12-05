/** Reads a kept chat's last message; set by the phone store once it loads. */
let reader: ((target: string) => string | undefined) | null = null;

export function setKeptPreviewReader(read: (target: string) => string | undefined) {
  reader = read;
}

/** A chat row's last message from the phone, for chats whose messages moved here. */
export function keptPreview(target: { botId: string } | { groupId: string }): string {
  return reader?.("botId" in target ? `bot:${target.botId}` : `group:${target.groupId}`) ?? "";
}
