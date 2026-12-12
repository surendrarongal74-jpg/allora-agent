import type {
  CapabilityInstall,
  IntegrationCatalogResult,
  IntegrationCatalogSurface,
  McpServer,
  McpSourcePreset,
} from "@rakazo/contracts";
import {
  CATALOG_SEARCH_QUERY_MAX_LENGTH,
  CATALOG_SEARCH_QUERY_MIN_LENGTH,
  isLoopbackHost,
  McpRemoteEndpointSchema,
} from "@rakazo/contracts";

type SourcePreset = McpSourcePreset & {
  /** Web origins the service accepts sign-in from, besides this machine. Omitted: any. */
  signInOrigins?: readonly string[];
};

/** MCP services offered as one-step sources. A preset with a URL always connects there. */
export const MCP_SOURCE_PRESETS: SourcePreset[] = [
  {
    id: "github",
    name: "GitHub",
    url: "https://api.githubcopilot.com/mcp/readonly",
    featured: true,
    credentialHelpUrl: "https://github.com/settings/personal-access-tokens/new",
  },
  { id: "linear", name: "Linear", url: "https://mcp.linear.app/mcp", signIn: true, featured: true },
  { id: "notion", name: "Notion", url: "https://mcp.notion.com/mcp", signIn: true, featured: true },
  // Free, open MCP servers: no account, no key and no paid plan, so they work for everyone.
  {
    id: "deepwiki",
    name: "DeepWiki",
    url: "https://mcp.deepwiki.com/mcp",
    noAuth: true,
    featured: true,
  },
  {
    id: "context7",
    name: "Context7",
    url: "https://mcp.context7.com/mcp",
    noAuth: true,
    featured: true,
  },
  {
    id: "huggingface",
    name: "Hugging Face",
    url: "https://huggingface.co/mcp",
    noAuth: true,
    featured: true,
  },
  { id: "gitmcp", name: "GitMCP Docs", url: "https://gitmcp.io/docs", noAuth: true, featured: true },
  {
    id: "cloudflare-docs",
    name: "Cloudflare Docs",
    url: "https://docs.mcp.cloudflare.com/mcp",
    noAuth: true,
  },
  { id: "fetch", name: "Fetch", url: "https://remote.mcpservers.org/fetch/mcp", noAuth: true },
  // The deployment's own build machine (infra/devtools): GitHub, websites, APKs, live previews,
  // deploys and social posting. The bearer token is any long random string; it is the person's
  // own key there. The address is the Codespace default and stays editable for other hosts.
  {
    id: "allora-devtools",
    name: "ALLORA Dev Tools",
    defaultUrl: "http://host.docker.internal:8790/mcp",
    featured: true,
  },
  // Remote MCP servers that sign the person in themselves (OAuth) or need no key at all.
  { id: "context7", name: "Context7 (library docs)", url: "https://mcp.context7.com/mcp", signIn: true, featured: true },
  { id: "deepwiki", name: "DeepWiki (GitHub repo docs)", url: "https://mcp.deepwiki.com/mcp", signIn: true, featured: true },
  { id: "exa", name: "Exa web search", url: "https://mcp.exa.ai/mcp", signIn: true, featured: true },
  { id: "huggingface", name: "Hugging Face", url: "https://huggingface.co/mcp", signIn: true, featured: true },
  { id: "sentry", name: "Sentry", url: "https://mcp.sentry.dev/mcp", signIn: true },
  { id: "supabase", name: "Supabase", url: "https://mcp.supabase.com/mcp", signIn: true, featured: true },
  { id: "neon", name: "Neon Postgres", url: "https://mcp.neon.tech/mcp", signIn: true },
  { id: "vercel", name: "Vercel", url: "https://mcp.vercel.com", signIn: true, featured: true },
  { id: "cloudflare-docs", name: "Cloudflare Docs", url: "https://docs.mcp.cloudflare.com/mcp", signIn: true },
  { id: "stripe", name: "Stripe", url: "https://mcp.stripe.com", signIn: true },
  { id: "paypal", name: "PayPal", url: "https://mcp.paypal.com/mcp", signIn: true },
  { id: "canva", name: "Canva", url: "https://mcp.canva.com/mcp", signIn: true, featured: true },
  { id: "figma", name: "Figma", url: "https://mcp.figma.com/mcp", signIn: true },
  { id: "atlassian", name: "Jira & Confluence", url: "https://mcp.atlassian.com/v1/mcp", signIn: true },
  { id: "asana", name: "Asana", url: "https://mcp.asana.com/v2/mcp", signIn: true },
  { id: "monday", name: "monday.com", url: "https://mcp.monday.com/mcp", signIn: true },
  { id: "intercom", name: "Intercom", url: "https://mcp.intercom.com/mcp", signIn: true },
  { id: "semgrep", name: "Semgrep", url: "https://mcp.semgrep.ai/mcp", signIn: true },
  { id: "microsoft-learn", name: "Microsoft Learn", url: "https://learn.microsoft.com/api/mcp", signIn: true },
  // A self-hosted Executor serves the same endpoint at its own origin, so the URL stays editable.
  { id: "executor", name: "Executor", defaultUrl: "https://mcp.executor.sh/mcp", signIn: true },
];

/** The presets a deployment at `webOrigin` can connect. */
export function mcpSourcePresetsFor(webOrigin: string): McpSourcePreset[] {
  const { origin, hostname } = new URL(webOrigin);
  return MCP_SOURCE_PRESETS.flatMap(({ signInOrigins, ...preset }) =>
    !signInOrigins || signInOrigins.includes(origin) || isLoopbackHost(hostname) ? [preset] : [],
  );
}

export type SignInMcpServer = { name: string; endpoint: string };

/** Remote MCP servers a person can connect by signing in, without pasting a key first. */
export function signInMcpServers(results: readonly IntegrationCatalogResult[]): SignInMcpServer[] {
  return catalogMcpServers(results, { signInOnly: true }).map(({ name, source }) => ({
    name,
    endpoint: source,
  }));
}

export type CatalogMcpServer = {
  name: string;
  source: string;
  auth: IntegrationCatalogSurface["auth"];
};

export function catalogMcpServers(
  results: readonly IntegrationCatalogResult[],
  {
    signInOnly = false,
    excludedNames = [],
  }: { signInOnly?: boolean; excludedNames?: readonly string[] } = {},
): CatalogMcpServer[] {
  const excluded = new Set(excludedNames.map((name) => name.toLowerCase()));
  const servers = new Map<string, CatalogMcpServer>();
  for (const { name, surfaces } of results) {
    if (excluded.has(name.toLowerCase())) continue;
    for (const { kind, source, auth } of surfaces) {
      if (kind !== "mcp" || !source?.startsWith("https://")) continue;
      if (!McpRemoteEndpointSchema.safeParse(source).success || servers.has(source)) continue;
      if (signInOnly && (auth?.type === "bearer" || auth?.type === "header")) continue;
      if (auth?.type === "header" && !auth.headerName) continue;
      servers.set(source, { name, source, auth });
    }
  }
  return [...servers.values()];
}

/** Featured presets while browsing, and every preset whose name matches a search. */
export function browseMcpPresets(presets: readonly McpSourcePreset[], query: string) {
  const term = query.trim().toLowerCase();
  return presets.filter((preset) =>
    term ? preset.name.toLowerCase().includes(term) : preset.featured,
  );
}

/** Addresses already added through either of the remote MCP connection flows. */
export function addedMcpEndpoints(
  sources: readonly Pick<CapabilityInstall, "kind" | "source">[],
  servers: readonly Pick<McpServer, "endpoint">[],
): Set<string> {
  return new Set([
    ...sources.filter(({ kind }) => kind === "mcp").map(({ source }) => source),
    ...servers.map(({ endpoint }) => endpoint).filter((endpoint) => endpoint !== null),
  ]);
}

export function publicMcpCatalogQuery(value: string, requestedQuery: string | null) {
  const query = value.trim();
  const eligible =
    query.length >= CATALOG_SEARCH_QUERY_MIN_LENGTH &&
    query.length <= CATALOG_SEARCH_QUERY_MAX_LENGTH;
  return {
    input: { query, usePublicCatalog: true },
    eligible,
    requested: eligible && requestedQuery === query,
  };
}
