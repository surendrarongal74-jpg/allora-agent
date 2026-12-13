/** Shared by connection settings and reporting before the full API module can load. */
export const API_BASE_STORAGE_KEY = "rakazo.api_base";
export const LOCAL_API = "http://127.0.0.1:3100";
/** ALLORA's own server: release builds sign up here with no server step. */
export const ALLORA_SERVER = "https://5173-agrenfs23dnn3ep3o7n2dl55lm.instabox.tech";
/**
 * ALLORA servers earlier builds connected to. A device that saved one of them follows the current
 * server instead, so an update never strands it on a server that is gone.
 */
export const RETIRED_ALLORA_SERVERS: readonly string[] = [
  "https://didactic-space-goggles-7775gxr7xqqhp97w-5173.app.github.dev",
  "https://legendary-space-disco-jjw6gwg9547v3p96g-5173.app.github.dev",
];

/** True for a saved server URL that should give way to the current default. */
export function isRetiredAlloraServer(url: string): boolean {
  try {
    const origin = new URL(url).origin;
    return RETIRED_ALLORA_SERVERS.some((retired) => new URL(retired).origin === origin);
  } catch {
    return false;
  }
}
/**
 * Set at build time with EXPO_PUBLIC_DEFAULT_SERVER_URL (or the older EXPO_PUBLIC_API_URL).
 * Without either, release bundles use ALLORA's server and development keeps the local one.
 * A server the user saved always wins over this default.
 */
export const DEFAULT_API =
  process.env.EXPO_PUBLIC_DEFAULT_SERVER_URL ||
  process.env.EXPO_PUBLIC_API_URL ||
  (process.env.NODE_ENV === "production" ? ALLORA_SERVER : LOCAL_API);
