/**
 * ALLORA's own website. User-facing links (plugin submission, integration pages, privacy, terms,
 * support, docs) point here instead of the upstream Rakazo site.
 */
export const ALLORA_SITE_URL = "https://allora-agent-flame.vercel.app";

/** A page on the ALLORA website; `path` starts with `/`. */
export const alloraSiteUrl = (path: string): string => `${ALLORA_SITE_URL}${path}`;
