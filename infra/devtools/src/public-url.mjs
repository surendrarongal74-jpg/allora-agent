import { run } from "./proc.mjs";

/**
 * The URL a person's phone or browser opens for a port on this machine. In a Codespace that is
 * the forwarded https address (made public so the chat preview can load it); elsewhere
 * DEVTOOLS_PUBLIC_URL_TEMPLATE, such as https://{port}.preview.example.com or http://203.0.113.5:{port}.
 */
export async function publicUrl(port, path = "/") {
  const { CODESPACE_NAME, GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN } = process.env;
  if (CODESPACE_NAME && GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN) {
    await run("gh", ["codespace", "ports", "visibility", `${port}:public`, "-c", CODESPACE_NAME], {
      timeoutMs: 30_000,
    }).catch(() => undefined);
    return `https://${CODESPACE_NAME}-${port}.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}${path}`;
  }
  const template = process.env.DEVTOOLS_PUBLIC_URL_TEMPLATE || "http://localhost:{port}";
  return `${template.replace("{port}", String(port)).replace(/\/$/, "")}${path}`;
}

/** The block the chat renders as a live preview. The agent copies it into its reply as is. */
export function previewBlock(url) {
  return `\`\`\`allora-preview\n${url}\n\`\`\``;
}
