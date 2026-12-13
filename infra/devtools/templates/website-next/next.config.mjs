/** Static export, so any host (Vercel, Netlify, Cloudflare Pages) can serve the `out` folder. */
const nextConfig = { output: "export", images: { unoptimized: true }, allowedDevOrigins: ["*"] };
export default nextConfig;
