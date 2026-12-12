import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// allowedHosts: previews open through forwarded hosts (Codespaces, tunnels) the dev server cannot know.
export default defineConfig({
  plugins: [react()],
  server: { host: true, allowedHosts: true },
  preview: { host: true, allowedHosts: true },
  build: { chunkSizeWarningLimit: 1500 },
});
