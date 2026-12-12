// build_website, deploy_website and build_apk: start from prewarmed templates (node_modules
// already installed) so a new project is ready in seconds and a build takes minutes, not tens.
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { jobStatus, run, sh, startJob, tail } from "./proc.mjs";
import { projectPath, slug, startPreview } from "./projects.mjs";
import { publicUrl } from "./public-url.mjs";
import { DATA_DIR, readSecrets, updateSecrets } from "./store.mjs";

export const TEMPLATES_DIR = process.env.DEVTOOLS_TEMPLATES_DIR || join(DATA_DIR, "templates");
export const DOWNLOADS_DIR = join(DATA_DIR, "downloads");
export const DOWNLOADS_PORT = Number(process.env.DEVTOOLS_DOWNLOADS_PORT || 8791);

/** Copies a template; node_modules is hard-linked, so it costs no time and no disk. */
async function copyTemplate(template, dir) {
  const source = join(TEMPLATES_DIR, template);
  if (!existsSync(source))
    throw new Error(`Template ${template} is not prewarmed yet. Run infra/devtools/prewarm.sh on the server.`);
  if (existsSync(dir)) throw new Error(`${dir.split("/").pop()} already exists; pick another name or edit it.`);
  mkdirSync(dir, { recursive: true });
  await sh(
    `shopt -s dotglob; for f in '${source}'/*; do n=$(basename "$f"); if [ "$n" = node_modules ]; then cp -al "$f" .; else cp -a "$f" .; fi; done`,
    { cwd: dir, timeoutMs: 300_000 },
  );
}

function deployToken(user, provider) {
  const token = readSecrets(user).deploy?.[provider];
  if (!token?.token)
    throw new Error(`No ${provider} token saved. Ask the user for one, then call set_deploy_token.`);
  return token;
}

async function deploy(user, dir, target, name, outDir = "dist") {
  if (target === "vercel") {
    const { token } = deployToken(user, "vercel");
    const out = await run("vercel", ["deploy", "--prod", "--yes", "--token", token, "--name", name], {
      cwd: dir,
      timeoutMs: 600_000,
    });
    return { url: out.match(/https:\/\/[^\s]+\.vercel\.app/g)?.pop() ?? tail(out, 500) };
  }
  if (target === "netlify") {
    const { token, site } = deployToken(user, "netlify");
    const siteArgs = site ? ["--site", site] : ["--create-site", name];
    const out = await run("netlify", ["deploy", "--prod", "--dir", outDir, "--auth", token, ...siteArgs, "--json"], {
      cwd: dir,
      timeoutMs: 600_000,
    });
    const parsed = JSON.parse(out.slice(out.indexOf("{")));
    return { url: parsed.deploy_url || parsed.url };
  }
  if (target === "cloudflare") {
    const { token, accountId } = deployToken(user, "cloudflare");
    const env = { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: accountId || "" };
    await run("wrangler", ["pages", "project", "create", name, "--production-branch", "main"], {
      cwd: dir,
      env,
      timeoutMs: 120_000,
    }).catch(() => undefined);
    const out = await run("wrangler", ["pages", "deploy", outDir, "--project-name", name, "--branch", "main"], {
      cwd: dir,
      env,
      timeoutMs: 600_000,
    });
    return { url: out.match(/https:\/\/[^\s]+\.pages\.dev/g)?.pop() ?? `https://${name}.pages.dev` };
  }
  throw new Error("target must be vercel, netlify or cloudflare");
}

export const builderTools = [
  {
    name: "build_website",
    description:
      "Create a polished website in seconds from a prewarmed Vite + React + Tailwind template with an interactive Three.js (react-three-fiber) 3D hero, scroll reveals and glass UI, fill it with the given content, build it, and start a live preview. framework next uses a Next.js + Tailwind template instead. Then refine it by editing files with project_write_file (the preview reloads live). Optionally deploy to vercel, netlify or cloudflare with the user's saved token.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Short project name; becomes the folder." },
        title: { type: "string" },
        tagline: { type: "string" },
        description: { type: "string" },
        accent: { type: "string", description: "Accent color, such as #7c5cff." },
        font: { type: "string", description: "A Google Font family, such as Inter, Poppins or Noto Sans." },
        sections: {
          type: "array",
          items: {
            type: "object",
            properties: { heading: { type: "string" }, body: { type: "string" } },
            required: ["heading", "body"],
          },
        },
        cta: { type: "object", properties: { label: { type: "string" }, url: { type: "string" } } },
        contact: { type: "object", properties: { email: { type: "string" }, phone: { type: "string" } } },
        framework: { type: "string", enum: ["vite", "next"] },
        deploy: { type: "string", enum: ["none", "vercel", "netlify", "cloudflare"] },
      },
      required: ["name", "title"],
    },
    async handler(user, args) {
      const folder = slug(args.name, "site");
      const dir = projectPath(user, folder);
      const next = args.framework === "next";
      await copyTemplate(next ? "website-next" : "website", dir);
      const content = {
        title: args.title,
        tagline: args.tagline || "",
        description: args.description || "",
        accent: args.accent || "#7c5cff",
        font: args.font || "Inter",
        cta: args.cta || { label: "Get started", url: "#features" },
        sections: args.sections || [],
        contact: args.contact || {},
      };
      writeFileSync(join(dir, next ? "content.json" : "src/content.json"), JSON.stringify(content, null, 2));
      const built = await run("npm", ["run", "build"], { cwd: dir, timeoutMs: 600_000 }).then(
        () => ({ ok: true }),
        (error) => ({ ok: false, log: tail(String(error.message), 3000) }),
      );
      const preview = await startPreview(user, folder);
      const deployed =
        args.deploy && args.deploy !== "none" && built.ok
          ? await deploy(user, dir, args.deploy, folder, next ? "out" : "dist").catch((error) => ({
              error: String(error.message),
            }))
          : undefined;
      return {
        folder,
        build: built,
        preview_url: preview.url,
        show_in_chat: preview.show_in_chat,
        deployed,
        files: next ? ["content.json", "app/page.tsx", "app/Hero3D.tsx"] : ["src/content.json", "src/App.jsx", "src/Hero3D.jsx", "src/index.css"],
        note: "Put show_in_chat in your reply exactly as given so the user sees the live site.",
      };
    },
  },
  {
    name: "set_deploy_token",
    description:
      "Save the user's hosting token (sealed, per user) for deploy_website: vercel (token), netlify (token, optional site id) or cloudflare (API token with Pages edit, and account_id).",
    inputSchema: {
      type: "object",
      properties: {
        provider: { type: "string", enum: ["vercel", "netlify", "cloudflare", "expo"] },
        token: { type: "string" },
        site: { type: "string" },
        account_id: { type: "string" },
      },
      required: ["provider", "token"],
    },
    async handler(user, { provider, token, site, account_id }) {
      updateSecrets(user, (secrets) => ({
        ...secrets,
        deploy: { ...secrets.deploy, [provider]: { token, site, accountId: account_id } },
      }));
      return { saved: provider };
    },
  },
  {
    name: "deploy_website",
    description: "Build and deploy a workspace website to vercel, netlify or cloudflare with the user's saved token.",
    inputSchema: {
      type: "object",
      properties: {
        folder: { type: "string" },
        target: { type: "string", enum: ["vercel", "netlify", "cloudflare"] },
        name: { type: "string" },
      },
      required: ["folder", "target"],
    },
    async handler(user, { folder, target, name }) {
      const dir = projectPath(user, folder);
      const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
      const next = Boolean(pkg.dependencies?.next);
      if (target !== "vercel") await run("npm", ["run", "build"], { cwd: dir, timeoutMs: 600_000 });
      return deploy(user, dir, target, slug(name || folder), next ? "out" : "dist");
    },
  },
  {
    name: "build_apk",
    description:
      "Build an installable Android APK and return a download link. Starts from a prewarmed Expo (React Native) template (or an existing Expo project folder), names it, and runs expo prebuild plus gradle assembleRelease on the build server (mode local, default), or an EAS cloud build with the user's saved expo token (mode eas). Pass url to make an app that opens a website. Returns a job id; check it with job_status every minute or so. Builds take a few minutes.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "App name shown on the phone." },
        folder: { type: "string", description: "Existing Expo project folder; omit to start from the template." },
        package_id: { type: "string", description: "Android package, such as com.example.myapp." },
        url: { type: "string", description: "Website the app opens in a full-screen WebView." },
        description: { type: "string" },
        accent: { type: "string" },
        mode: { type: "string", enum: ["local", "eas"] },
      },
      required: ["name"],
    },
    async handler(user, args) {
      const folder = args.folder || `${slug(args.name, "app")}-app`;
      const dir = projectPath(user, folder);
      if (!args.folder) {
        await copyTemplate("expo-app", dir);
        writeFileSync(
          join(dir, "content.json"),
          JSON.stringify(
            { title: args.name, description: args.description || "", accent: args.accent || "#7c5cff", cta: "Get started", url: args.url || "" },
            null,
            2,
          ),
        );
      }
      const appJsonPath = join(dir, "app.json");
      const appJson = existsSync(appJsonPath) ? JSON.parse(readFileSync(appJsonPath, "utf8")) : { expo: {} };
      const pkgId = args.package_id || `com.allora.${slug(args.name, "app").replace(/-/g, "")}`;
      appJson.expo = {
        ...appJson.expo,
        name: args.name,
        slug: slug(args.name, "app"),
        android: { ...appJson.expo?.android, package: pkgId },
      };
      writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2));
      if (args.mode === "eas") {
        const { token } = deployToken(user, "expo");
        const job = startJob(
          user,
          `EAS build ${args.name}`,
          "npx eas-cli build -p android --profile preview --non-interactive --no-wait --json",
          { cwd: dir, env: { EXPO_TOKEN: token } },
        );
        return { job_id: job.id, folder, note: "Check job_status; the log has the EAS build page and APK link." };
      }
      if (!process.env.ANDROID_HOME && !process.env.ANDROID_SDK_ROOT)
        throw new Error("The Android SDK is not installed on this server. Use mode eas, or run infra/devtools/install-toolchain.sh.");
      const id = randomBytes(8).toString("hex");
      const file = `${slug(args.name, "app")}.apk`;
      const job = startJob(
        user,
        `APK ${args.name}`,
        [
          "set -euo pipefail",
          "CI=1 npx expo prebuild --platform android --no-install --clean",
          "cd android",
          "sed -i 's/MaxMetaspaceSize=512m/MaxMetaspaceSize=1g/' gradle.properties || true",
          "./gradlew app:assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon --console=plain",
        ].join("\n"),
        {
          cwd: dir,
          onSuccess: async () => {
            const outputs = join(dir, "android/app/build/outputs/apk/release");
            const apk = readdirSync(outputs).find((name) => name.endsWith(".apk"));
            if (!apk) throw new Error("Gradle finished but no APK was found.");
            mkdirSync(join(DOWNLOADS_DIR, id), { recursive: true });
            copyFileSync(join(outputs, apk), join(DOWNLOADS_DIR, id, file));
            return { download_url: await publicUrl(DOWNLOADS_PORT, `/${id}/${file}`), folder };
          },
        },
      );
      return { job_id: job.id, folder, note: "Check job_status about once a minute; a first build can take 10 minutes, later ones a few." };
    },
  },
  {
    name: "job_status",
    description: "Status, recent log and result (such as an APK download_url) of a build or deploy job.",
    inputSchema: { type: "object", properties: { job_id: { type: "string" } }, required: ["job_id"] },
    async handler(user, { job_id }) {
      return jobStatus(user, job_id) ?? { error: "No such job (jobs end when the server restarts)." };
    },
  },
];
