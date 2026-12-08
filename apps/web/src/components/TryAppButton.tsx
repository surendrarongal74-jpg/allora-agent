import { Trans } from "@lingui/react/macro";
import { Smartphone } from "lucide-react";
import { Link } from "react-router-dom";
import { DOWNLOAD_PAGE_PATH } from "../lib/platform/app-download";
import { desktopBridge } from "../lib/platform/desktop";
import "../pages/download/download-page.css";

/**
 * The "Try app" pill that opens the Android download page. The desktop app already is an app,
 * so it shows only in a browser.
 */
export function TryAppButton() {
  if (desktopBridge()) return null;
  return (
    <Link
      to={DOWNLOAD_PAGE_PATH}
      data-testid="try-app-button"
      className="allora-try-app app-no-drag"
    >
      <Smartphone size={15} strokeWidth={1.75} />
      <span className="allora-try-app__label">
        <Trans>Try app</Trans>
      </span>
    </Link>
  );
}
