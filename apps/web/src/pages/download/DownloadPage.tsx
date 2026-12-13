import { Trans } from "@lingui/react/macro";
import { ArrowDownToLine, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { ANDROID_APK_URL } from "../../lib/platform/app-download";
import "./download-page.css";

/** The app download page, styled like the ALLORA website. Open to everyone, signed in or not. */
export function DownloadPage() {
  return (
    <div className="allora-dl" data-rakazo-surface="download">
      <header className="allora-dl__nav">
        <Link className="allora-dl__brand" to="/" aria-label="ALLORA">
          <span className="allora-dl__mark">
            <span>A</span>
            <i />
          </span>
          <span>ALLORA</span>
        </Link>
        <Link className="allora-dl__ghost" to="/">
          <Trans>Use in browser</Trans> <ArrowUpRight size={15} />
        </Link>
      </header>

      <main className="allora-dl__hero">
        <div>
          <span className="allora-dl__label">
            <Trans>ALLORA FOR ANDROID</Trans>
          </span>
          <h1>
            <Trans>
              Your agent,
              <br />
              <em>in your pocket.</em>
            </Trans>
          </h1>
          <p className="allora-dl__lead">
            <Trans>
              Take ALLORA everywhere. Chat with your agent, research, plan and get things done right
              from your phone.
            </Trans>
          </p>
          <div className="allora-dl__actions">
            <a className="allora-dl__cta" href={ANDROID_APK_URL} download>
              <Trans>Download for Android</Trans> <ArrowDownToLine size={16} />
            </a>
            <Link className="allora-dl__ghost" to="/">
              <Trans>Try it in your browser</Trans> <ArrowUpRight size={15} />
            </Link>
          </div>
          <ol className="allora-dl__steps">
            <li>
              <span>01</span>
              <p>
                <Trans>Tap Download for Android to get allora.apk.</Trans>
              </p>
            </li>
            <li>
              <span>02</span>
              <p>
                <Trans>Open the file and allow installs from your browser if asked.</Trans>
              </p>
            </li>
            <li>
              <span>03</span>
              <p>
                <Trans>Open ALLORA and sign in with the same account.</Trans>
              </p>
            </li>
          </ol>
        </div>
        <div className="allora-dl__stage" aria-hidden="true">
          <div className="allora-dl__orbit allora-dl__orbit--one" />
          <div className="allora-dl__orbit allora-dl__orbit--two" />
          <img src="/allora-mascot.png" alt="" />
          <span className="allora-dl__note allora-dl__note--left">
            <Trans>YOUR PERSONAL AGENT</Trans>
          </span>
          <span className="allora-dl__note allora-dl__note--right">
            <Trans>READY WHEN YOU ARE</Trans>
          </span>
        </div>
      </main>

      <section className="allora-dl__band">
        <h2>
          <Trans>
            Make room for <em>what&apos;s possible.</em>
          </Trans>
        </h2>
        <p className="allora-dl__band-copy">
          <Trans>An iOS version is planned. Until then, ALLORA works in any browser.</Trans>
        </p>
        <a className="allora-dl__cta" href={ANDROID_APK_URL} download>
          <Trans>Get the app</Trans> <ArrowDownToLine size={16} />
        </a>
      </section>

      <footer className="allora-dl__footer">
        <span>
          <Trans>PERSONAL AI. MORE POSSIBILITIES.</Trans>
        </span>
        <a href="mailto:allorasupport@gmail.com">allorasupport@gmail.com</a>
      </footer>
    </div>
  );
}
