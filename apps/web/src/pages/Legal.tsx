import { Trans } from "@lingui/react/macro";
import { ChatMarkdown } from "@rakazo/chat-ui/web";
import type { LegalDocumentKind } from "@rakazo/core";
import { legalDocument } from "@rakazo/core";
import { Link } from "react-router-dom";
import { WindowChrome } from "../components/WindowChrome";

/** The Terms of Service or Privacy Policy, readable signed in or out. */
export function LegalPage({ kind }: { kind: LegalDocumentKind }) {
  const document = legalDocument(kind);
  return (
    <div className="flex min-h-full flex-col bg-background" data-rakazo-surface="legal">
      <div className="app-drag flex gap-2 px-5 py-[18px]">
        <WindowChrome />
      </div>
      <main className="mx-auto w-full max-w-[720px] flex-1 px-5 pb-16">
        <h1 className="text-heading1 text-foreground">
          {kind === "terms" ? <Trans>Terms of Service</Trans> : <Trans>Privacy Policy</Trans>}
        </h1>
        <p className="mt-1 mb-6 text-body text-muted-foreground">{document.effectiveDate}</p>
        <ChatMarkdown>{document.markdown}</ChatMarkdown>
        <nav className="mt-10 flex gap-4 text-body text-muted-foreground">
          <Link to={kind === "terms" ? "/privacy" : "/terms"} className="underline">
            {kind === "terms" ? <Trans>Privacy Policy</Trans> : <Trans>Terms of Service</Trans>}
          </Link>
          <Link to="/" className="underline">
            <Trans>Back to ALLORA</Trans>
          </Link>
        </nav>
      </main>
    </div>
  );
}
