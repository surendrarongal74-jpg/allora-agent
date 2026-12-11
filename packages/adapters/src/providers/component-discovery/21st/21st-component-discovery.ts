import type { RemoteTransportDependencies } from "../../../mcp/remote-mcp.js";
import { callRemoteMcpTool } from "../../../mcp/remote-mcp.js";
import type {
  ComponentDiscoveryConfig,
  ComponentDiscoveryProvider,
  ComponentSuggestion,
} from "../../../web-projects/component-discovery.js";

/** The 21st.dev MCP server (successor of the Magic MCP), searched with its `search` tool. */
const ENDPOINT = "https://21st.dev/api/mcp";
const TEXT_MAX = 500;

const clip = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, TEXT_MAX) : undefined;

function suggestion(item: Record<string, unknown>): ComponentSuggestion | undefined {
  const name = clip(item.name) ?? clip(item.title) ?? clip(item.component_name);
  if (!name) return undefined;
  const description = clip(item.description) ?? clip(item.summary);
  const url = clip(item.url) ?? clip(item.link) ?? clip(item.demo_url);
  const install = clip(item.install) ?? clip(item.install_command) ?? clip(item.installCommand);
  return {
    name,
    ...(description ? { description } : {}),
    ...(url && /^https:\/\//.test(url) ? { url } : {}),
    ...(install ? { install } : {}),
  };
}

/** The first list of objects in a payload, however deep the server wraps it. */
function firstList(value: unknown, depth = 0): Record<string, unknown>[] | undefined {
  if (depth > 4 || !value || typeof value !== "object") return undefined;
  if (Array.isArray(value)) {
    return value.every((item) => item && typeof item === "object" && !Array.isArray(item))
      ? (value as Record<string, unknown>[])
      : undefined;
  }
  for (const child of Object.values(value)) {
    const found = firstList(child, depth + 1);
    if (found) return found;
  }
  return undefined;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}

/**
 * Suggestions from a `search` result. The server answers with structured content or with JSON in
 * its text blocks; anything else becomes one suggestion carrying the text, so nothing is dropped.
 */
export function parseComponentSearchResult(result: unknown, limit: number): ComponentSuggestion[] {
  const envelope = (result ?? {}) as { structuredContent?: unknown; content?: unknown };
  const texts = Array.isArray(envelope.content)
    ? envelope.content
        .map((block) => (block as { text?: unknown }).text)
        .filter((text): text is string => typeof text === "string")
    : [];
  const list =
    firstList(envelope.structuredContent) ??
    texts
      .map(parseJson)
      .reduce<Record<string, unknown>[] | undefined>(
        (found, parsed) => found ?? firstList(parsed),
        undefined,
      );
  if (list) {
    return list
      .map(suggestion)
      .filter((item): item is ComponentSuggestion => item !== undefined)
      .slice(0, limit);
  }
  const text = clip(texts.join("\n"));
  return text ? [{ name: "Search results", description: text }] : [];
}

export function createComponentDiscovery(
  config: ComponentDiscoveryConfig,
  transport: RemoteTransportDependencies = {},
): ComponentDiscoveryProvider {
  const { apiKey } = config;
  if (!apiKey) {
    throw new Error("This component discovery provider needs COMPONENT_DISCOVERY_API_KEY.");
  }
  return {
    id: "21st",
    async search(query, { limit, signal }) {
      const result = await callRemoteMcpTool(
        {
          ...transport,
          endpoint: config.url ?? ENDPOINT,
          headers: { "x-api-key": apiKey },
          signal,
        },
        "search",
        { query },
      );
      return parseComponentSearchResult(result, limit);
    },
  };
}
