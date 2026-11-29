import type { ServiceWorkerScope } from "./service-worker";
import { installServiceWorker } from "./service-worker";

declare const self: ServiceWorkerScope;
// Replaced with the built shell and its versioned cache name by the PWA build plugin.
declare const __ALLORA_SW_PRECACHE__: string[];
declare const __ALLORA_SW_CACHE__: string;

installServiceWorker(self, __ALLORA_SW_PRECACHE__, __ALLORA_SW_CACHE__);
