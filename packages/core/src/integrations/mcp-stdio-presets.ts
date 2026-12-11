/** A local MCP server offered as a starting point when adding a stdio server. */
export type McpStdioPreset = {
  id: string;
  name: string;
  command: string;
  args: readonly string[];
};

/**
 * Stdio servers the add form can fill in. Each runs only where the operator turned stdio
 * servers on and allowlisted its command, and packages stay pinned so an update is a reviewed
 * change.
 */
export const MCP_STDIO_PRESETS: readonly McpStdioPreset[] = [
  {
    // Performance traces, console and network reads, screenshots and accessibility checks in a
    // real Chrome, for debugging a site the agent built.
    id: "chrome-devtools",
    name: "Chrome DevTools",
    command: "npx",
    args: ["-y", "chrome-devtools-mcp@1.16.0", "--headless", "--isolated", "--no-usage-statistics"],
  },
];
