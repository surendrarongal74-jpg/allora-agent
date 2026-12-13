/**
 * A ```allora-preview fence holds the address of a site or app the bot is running (a dev server
 * or a deploy). Chat shows it live inline: an iframe on web, a WebView on mobile.
 */
export function isLivePreviewFence(info: string | undefined | null): boolean {
  const name = (info ?? "").trim().split(/\s+/)[0]?.toLowerCase();
  return name === "allora-preview" || name === "preview";
}

/** The preview's address when the fence holds one http(s) URL, otherwise undefined. */
export function livePreviewUrl(source: string): string | undefined {
  const line = source.trim().split(/\s+/)[0] ?? "";
  try {
    const url = new URL(line);
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    if (url.username || url.password) return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}
