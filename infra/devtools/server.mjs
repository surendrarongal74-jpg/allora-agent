#!/usr/bin/env node
// ALLORA dev tools: a Model Context Protocol server (Streamable HTTP, JSON responses) that gives
// the agent a real build machine: GitHub clone/push, website and Android APK builds from
// prewarmed templates, live previews, deploys, and social posting through official APIs.
// Connect it in ALLORA as an MCP server at http://<host>:8790/mcp with any long random bearer
// token: the token is the user's own key here (it names and seals their workspace and secrets).
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { join, normalize } from "node:path";
import { builderTools, DOWNLOADS_DIR, DOWNLOADS_PORT } from "./src/builders.mjs";
import { githubTools } from "./src/github.mjs";
import { projectTools } from "./src/projects.mjs";
import { publicUrl } from "./src/public-url.mjs";
import { oauthCallback, socialTools, startScheduler } from "./src/social.mjs";
import { userFromToken } from "./src/store.mjs";

const PORT = Number(process.env.DEVTOOLS_PORT || 8790);
const VERSION = "1.0.0";
const log = (...args) => console.log(new Date().toISOString(), ...args);

const INSTRUCTIONS = `ALLORA dev tools run on a build server with Node LTS, pnpm, Expo/EAS, the Android SDK, JDK 17, Gradle, Vercel, Netlify and Wrangler CLIs, git and gh.
- Websites: call build_website for a fast start (Vite + React + Tailwind + an interactive Three.js hero), then refine the files with project_write_file. Aim for polished, modern, responsive and interactive UI: strong typography, generous spacing, motion on hover and scroll, accessible contrast, and 3D where it adds delight.
- Every time a site or app is running, put the show_in_chat block from the tool result in your reply exactly as given, so the user sees the live preview inside the chat.
- Android apps: build_apk returns a job; poll job_status about once a minute and share download_url when it succeeds.
- GitHub: set_github_token with a token the user gave, then github_clone / github_push.
- Social: social_connect only the user's own existing accounts (official OAuth link, or a token the user created); then social_post, social_schedule, social_analytics, social_comments and social_reply use them. Confirm text, account and time before posting or replying publicly. If social_connect says no sign-in app is set up, tell the user exactly which DEVTOOLS_<PLATFORM>_CLIENT_ID / _CLIENT_SECRET it names. Never create accounts, and never spend on ads without approval.`;

const publicBase = async () => (await publicUrl(DOWNLOADS_PORT, "/")).replace(/\/$/, "");
const tools = [...projectTools, ...builderTools, ...githubTools, ...socialTools(publicBase)];
const byName = new Map(tools.map((tool) => [tool.name, tool]));

function bearerToken(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return token.length >= 16 ? token : null;
}

async function handleRpc(message, token) {
  const { id, method, params } = message;
  const reply = (result) => ({ jsonrpc: "2.0", id, result });
  const fail = (code, text) => ({ jsonrpc: "2.0", id, error: { code, message: text } });
  if (method === "initialize")
    return reply({
      protocolVersion: params?.protocolVersion || "2025-03-26",
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "allora-devtools", version: VERSION },
      instructions: INSTRUCTIONS,
    });
  if (method === "ping") return reply({});
  if (method === "tools/list")
    return reply({ tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
  if (method === "tools/call") {
    const tool = byName.get(params?.name);
    if (!tool) return fail(-32602, `Unknown tool ${params?.name}`);
    const user = userFromToken(token);
    try {
      const result = await tool.handler(user, params.arguments ?? {}, { token });
      const failed = result && typeof result === "object" && "error" in result;
      return reply({ content: [{ type: "text", text: JSON.stringify(result ?? { ok: true }, null, 2) }], isError: failed });
    } catch (error) {
      log(`tool ${tool.name} failed:`, error.message);
      return reply({ content: [{ type: "text", text: String(error.message || error) }], isError: true });
    }
  }
  if (id === undefined) return null; // a notification
  return fail(-32601, `Method ${method} not found`);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 10_000_000) reject(new Error("too large"));
      else chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/health") return res.end("ok");
  if (url.pathname !== "/mcp") return res.writeHead(404).end();
  if (req.method !== "POST") return res.writeHead(405, { Allow: "POST" }).end();
  const token = bearerToken(req);
  if (!token)
    return res
      .writeHead(401, { "Content-Type": "application/json", "WWW-Authenticate": "Bearer" })
      .end(JSON.stringify({ error: "Send a bearer token of at least 16 characters; it is your personal key." }));
  let payload;
  try {
    payload = JSON.parse(await readBody(req));
  } catch {
    return res.writeHead(400).end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }));
  }
  const batch = Array.isArray(payload) ? payload : [payload];
  const replies = (await Promise.all(batch.map((message) => handleRpc(message, token)))).filter(Boolean);
  if (!replies.length) return res.writeHead(202).end();
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify(Array.isArray(payload) ? replies : replies[0]));
}).listen(PORT, "0.0.0.0", () => log(`allora-devtools MCP on :${PORT}/mcp`));

// Public side: APK downloads and OAuth sign-in redirects. Nothing here needs the bearer token.
createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/oauth/callback") {
    try {
      const platform = await oauthCallback(url.searchParams);
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(`<meta name=viewport content="width=device-width"><body style="font:18px system-ui;padding:40px;text-align:center">✅ ${platform} is connected. You can go back to ALLORA.</body>`);
    } catch (error) {
      return res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" }).end(String(error.message));
    }
  }
  const file = normalize(join(DOWNLOADS_DIR, decodeURIComponent(url.pathname)));
  if (!file.startsWith(`${DOWNLOADS_DIR}/`) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end("Not found");
  res.writeHead(200, {
    "Content-Type": file.endsWith(".apk") ? "application/vnd.android.package-archive" : "application/octet-stream",
    "Content-Length": statSync(file).size,
    "Content-Disposition": `attachment; filename="${file.split("/").pop()}"`,
  });
  createReadStream(file).pipe(res);
}).listen(DOWNLOADS_PORT, "0.0.0.0", () => log(`downloads and OAuth callback on :${DOWNLOADS_PORT}`));

startScheduler(log);
