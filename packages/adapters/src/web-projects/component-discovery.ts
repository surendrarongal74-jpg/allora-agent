/**
 * Finds ready-made components for a generated web project beyond the built-in catalog, from a
 * hosted component index. Off unless the operator configures a provider; the catalog in
 * `@rakazo/core/web-projects` answers either way.
 */

export interface ComponentSuggestion {
  name: string;
  description?: string;
  /** Where to read the component and its code. */
  url?: string;
  /** A command that adds it to a project, when the index gives one. */
  install?: string;
}

export interface ComponentDiscoveryProvider {
  id: string;
  search(
    query: string,
    options: { limit: number; signal?: AbortSignal },
  ): Promise<ComponentSuggestion[]>;
}

export type ComponentDiscoveryConfig = {
  provider?: string;
  apiKey?: string;
  /** Overrides the provider's own address, such as for a self-hosted mirror. */
  url?: string;
};

/** The COMPONENT_DISCOVERY_* settings, trimmed, with a blank value unset. */
export function componentDiscoveryConfigFromEnv(
  source: Record<string, string | undefined>,
): ComponentDiscoveryConfig {
  // Each setting is named in full so the deployment's environment allowlist check can find it.
  const value = (setting: string | undefined) => setting?.trim() || undefined;
  return {
    provider: value(source.COMPONENT_DISCOVERY_PROVIDER)?.toLowerCase(),
    apiKey: value(source.COMPONENT_DISCOVERY_API_KEY),
    url: value(source.COMPONENT_DISCOVERY_URL),
  };
}

type ProviderFactory = (config: ComponentDiscoveryConfig) => ComponentDiscoveryProvider;

// Loaded only when configured, so a deployment without one never imports its code.
const PROVIDERS: Record<string, () => Promise<ProviderFactory>> = {
  "21st": async () =>
    (await import("../providers/component-discovery/21st/21st-component-discovery.js"))
      .createComponentDiscovery,
};

/** The configured provider, or undefined when none is. Throws for a provider id it does not know. */
export async function configuredComponentDiscovery(
  config: ComponentDiscoveryConfig,
): Promise<ComponentDiscoveryProvider | undefined> {
  if (!config.provider || config.provider === "none") return undefined;
  const load = PROVIDERS[config.provider];
  if (!load) throw new Error(`Unknown component discovery provider "${config.provider}"`);
  return (await load())(config);
}
