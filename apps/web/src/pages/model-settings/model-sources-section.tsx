import { Trans } from "@lingui/react/macro";
import { Cloud, Cpu, Sparkles } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import type { ModelCredential } from "../../lib/models/model-auth";
import type { ConnectableProvider } from "./role-model-picker";
import { ProvidersSection } from "./providers-section";

type Source = "local" | "cloud" | "publik";

const sourceCards: Array<{
  id: Source;
  title: string;
  description: string;
  Icon: typeof Cpu;
}> = [
  {
    id: "local",
    title: "Local models",
    description: "Ollama, LM Studio and self-hosted models",
    Icon: Cpu,
  },
  {
    id: "cloud",
    title: "Cloud models",
    description: "Hosted AI providers and model APIs",
    Icon: Cloud,
  },
  {
    id: "publik",
    title: "Publik models",
    description: "Sign in to browse the Publik model catalogue",
    Icon: Sparkles,
  },
];

/**
 * Separates model sources without changing the existing credential, provider or connect flows.
 * Publik is shown as a first-class source, but is only actionable once its backend adapter exists.
 */
export function ModelSourcesSection({
  credentials,
  providers,
  name,
  disabled,
  onAdd,
  onOpen,
  panel,
}: {
  credentials: ModelCredential[];
  providers: ConnectableProvider[];
  name: (credential: ModelCredential) => string;
  disabled?: boolean;
  onAdd: (provider: ConnectableProvider) => void;
  onOpen: (credential: ModelCredential) => void;
  panel?: ReactNode;
}) {
  const [source, setSource] = useState<Source>("cloud");
  const localCredentials = credentials.filter((entry) => entry.provider === "local");
  const cloudCredentials = credentials.filter((entry) => entry.provider !== "local");
  const localProviders = providers.filter((entry) => entry.id === "local");
  const cloudProviders = providers.filter((entry) => entry.id !== "local");

  return (
    <section className="mb-8" data-testid="model-sources">
      <div className="mb-3">
        <h2 className="text-heading2 font-semibold text-foreground">
          <Trans>Choose your model source</Trans>
        </h2>
        <p className="mt-1 text-body-sm text-muted-foreground">
          <Trans>Switch between models running locally, in the cloud, or through Publik.</Trans>
        </p>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="tablist" aria-label="Model sources">
        {sourceCards.map(({ id, title, description, Icon }) => {
          const active = source === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`model-source-panel-${id}`}
              onClick={() => setSource(id)}
              className={`group flex min-h-28 flex-col items-start gap-2 rounded-2xl border p-4 text-start transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                active
                  ? "border-primary/50 bg-primary/10 shadow-[0_8px_30px_rgba(30,64,175,0.14)]"
                  : "border-border/70 bg-card/55 hover:border-border hover:bg-accent/60"
              }`}
            >
              <span className={`grid size-9 place-items-center rounded-xl ${active ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>
                <Icon size={18} strokeWidth={1.8} />
              </span>
              <span className="font-semibold text-foreground">{title}</span>
              <span className="text-xs leading-relaxed text-muted-foreground">{description}</span>
            </button>
          );
        })}
      </div>

      <div
        id={`model-source-panel-${source}`}
        role="tabpanel"
        className="mt-4 rounded-2xl border border-border/70 bg-card/55 p-4 backdrop-blur-xl"
      >
        {source === "local" ? (
          <>
            <div className="mb-3">
              <h3 className="font-semibold text-foreground"><Trans>Local providers</Trans></h3>
              <p className="mt-1 text-body-sm text-muted-foreground">
                <Trans>Connect a model server running on your device or your own infrastructure.</Trans>
              </p>
            </div>
            <ProvidersSection
              credentials={localCredentials}
              providers={localProviders}
              name={name}
              disabled={disabled}
              onAdd={onAdd}
              onOpen={onOpen}
              panel={panel}
            />
            {!localCredentials.length && !localProviders.length ? (
              <p className="mt-2 text-body-sm text-muted-foreground">
                <Trans>No local model server is configured on this ALLORA deployment yet.</Trans>
              </p>
            ) : null}
          </>
        ) : null}
        {source === "cloud" ? (
          <>
            <div className="mb-3">
              <h3 className="font-semibold text-foreground"><Trans>Cloud providers</Trans></h3>
              <p className="mt-1 text-body-sm text-muted-foreground">
                <Trans>Connect a hosted provider, then open it to browse and select its models.</Trans>
              </p>
            </div>
            <ProvidersSection
              credentials={cloudCredentials}
              providers={cloudProviders}
              name={name}
              disabled={disabled}
              onAdd={onAdd}
              onOpen={onOpen}
              panel={panel}
            />
          </>
        ) : null}
        {source === "publik" ? (
          <div className="rounded-xl border border-dashed border-border/80 bg-background/35 p-5">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <Sparkles size={18} />
              <Trans>Publik model access</Trans>
            </div>
            <p className="mt-2 max-w-2xl text-body-sm leading-relaxed text-muted-foreground">
              <Trans>
                Publik is not registered as a model provider in this repository's current backend.
                No Publik models are being hidden from this list, and no sample models are shown.
                Add the official optional Publik sign-in and catalogue adapter to enable this section.
              </Trans>
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
