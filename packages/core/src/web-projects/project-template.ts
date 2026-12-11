/**
 * The starter a new web project is scaffolded from: a single-page React app with utility CSS,
 * a dev server that listens on every interface, and a component preview page that renders each
 * `*.stories.tsx` example on its own (Component Story Format), so components can be checked
 * in isolation as well as in the page.
 */

import type { WebProjectTemplateId } from "./component-catalog.js";
import { templatePackages } from "./component-catalog.js";
import { componentTemplateFiles } from "./component-templates.js";

export const WEB_PROJECT_DEV_PORT = 5173;
/** Where the component preview lives, relative to the dev server's root. */
export const WEB_PROJECT_PREVIEW_PATH = "/preview.html";
/** The window global the preview page lists its stories in, as `Title/Export` names. */
export const WEB_PROJECT_STORIES_GLOBAL = "__ALLORA_STORIES__";

const PROJECT_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function isWebProjectName(name: string): boolean {
  return PROJECT_NAME.test(name);
}

function packageJson(name: string, dependencies: Record<string, string>): string {
  return `${JSON.stringify(
    {
      name,
      private: true,
      version: "0.0.0",
      type: "module",
      scripts: {
        dev: "vite",
        build: "vite build",
        preview: `vite preview --host 0.0.0.0 --port ${WEB_PROJECT_DEV_PORT + 1}`,
      },
      dependencies: Object.fromEntries(
        Object.entries({ react: "^19.3.0", "react-dom": "^19.3.0", ...dependencies }).sort(
          ([a], [b]) => a.localeCompare(b),
        ),
      ),
      devDependencies: {
        "@tailwindcss/vite": "^4.3.0",
        "@types/react": "^19.3.0",
        "@types/react-dom": "^19.3.0",
        "@vitejs/plugin-react": "^6.3.0",
        tailwindcss: "^4.3.0",
        vite: "^8.4.0",
      },
    },
    null,
    2,
  )}\n`;
}

const VITE_CONFIG = `import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": resolve(import.meta.dirname, "src") } },
  server: { host: "0.0.0.0", port: ${WEB_PROJECT_DEV_PORT} },
  build: {
    rollupOptions: {
      input: { main: resolve(import.meta.dirname, "index.html"), preview: resolve(import.meta.dirname, "preview.html") },
    },
  },
});
`;

const TSCONFIG = `${JSON.stringify(
  {
    compilerOptions: {
      target: "ES2022",
      lib: ["ES2023", "DOM", "DOM.Iterable"],
      module: "ESNext",
      moduleResolution: "bundler",
      jsx: "react-jsx",
      strict: true,
      skipLibCheck: true,
      noEmit: true,
      types: ["vite/client"],
      paths: { "@/*": ["./src/*"] },
    },
    include: ["src"],
  },
  null,
  2,
)}\n`;

function indexHtml(title: string): string {
  const safe = title.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" href="data:," />
    <meta name="description" content="${safe}" />
    <title>${safe}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;
}

const PREVIEW_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" href="data:," />
    <title>Component preview</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/preview/main.tsx"></script>
  </body>
</html>
`;

const MAIN_TSX = `import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
`;

function appTsx(title: string): string {
  return `import { Button } from "./components/Button";

export default function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 p-8">
      <h1 className="text-4xl font-bold text-slate-900">{${JSON.stringify(title)}}</h1>
      <p className="text-lg text-slate-700">Start editing src/App.tsx.</p>
      <div>
        <Button>Get started</Button>
      </div>
    </main>
  );
}
`;
}

const BUTTON_TSX = `import type { ButtonHTMLAttributes } from "react";

export function Button({ className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={\`rounded-md bg-slate-900 px-4 py-2 font-medium text-white hover:bg-slate-700 \${className}\`}
      {...props}
    />
  );
}
`;

const BUTTON_STORIES = `import { Button } from "./Button";

export default { title: "Button", component: Button };

export const Primary = { args: { children: "Continue" } };
export const Disabled = { args: { children: "Continue", disabled: true } };
`;

const PREVIEW_MAIN = `import type { ComponentType } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";

type Meta = { title?: string; component?: ComponentType<Record<string, unknown>>; args?: Record<string, unknown> };
type Story = ComponentType | { args?: Record<string, unknown>; render?: (args: Record<string, unknown>) => unknown };

const modules = import.meta.glob<Record<string, unknown>>("../**/*.stories.tsx", { eager: true });
const stories = new Map<string, () => unknown>();
for (const [file, exports] of Object.entries(modules)) {
  const meta = (exports.default ?? {}) as Meta;
  const title = meta.title ?? file.replace(/^\\.\\.\\//, "").replace(/\\.stories\\.tsx$/, "");
  for (const [name, value] of Object.entries(exports)) {
    if (name === "default") continue;
    const story = value as Story;
    if (typeof story === "function") {
      const Component = story;
      stories.set(\`\${title}/\${name}\`, () => <Component />);
    } else if (story && typeof story === "object") {
      const args = { ...meta.args, ...story.args };
      const Component = meta.component;
      if (story.render) stories.set(\`\${title}/\${name}\`, () => story.render!(args));
      else if (Component) stories.set(\`\${title}/\${name}\`, () => <Component {...args} />);
    }
  }
}

(window as unknown as Record<string, unknown>).${WEB_PROJECT_STORIES_GLOBAL} = [...stories.keys()];
const selected = new URLSearchParams(location.search).get("story");
const render = selected ? stories.get(selected) : undefined;
createRoot(document.getElementById("root")!).render(
  render ? (
    <>{render() as never}</>
  ) : (
    <ul>
      {[...stories.keys()].map((name) => (
        <li key={name}>
          <a href={\`?story=\${encodeURIComponent(name)}\`}>{name}</a>
        </li>
      ))}
    </ul>
  ),
);
`;

const GITIGNORE = `node_modules
dist
.allora
`;

/**
 * Every file of a new project, by path relative to its folder. The starter has plain utility
 * classes; the other templates come with the component libraries the catalog lists for them.
 */
export function webProjectTemplate(
  name: string,
  title: string,
  template: WebProjectTemplateId = "starter",
): Record<string, string> {
  if (!isWebProjectName(name)) {
    throw new Error(
      "A project name is lowercase letters, digits and hyphens, up to 64 characters.",
    );
  }
  const base = {
    "package.json": packageJson(name, templatePackages(template)),
    "vite.config.ts": VITE_CONFIG,
    "tsconfig.json": TSCONFIG,
    "index.html": indexHtml(title),
    "preview.html": PREVIEW_HTML,
    ".gitignore": GITIGNORE,
    "src/main.tsx": MAIN_TSX,
    "src/App.tsx": appTsx(title),
    "src/index.css": '@import "tailwindcss";\n',
    "src/components/Button.tsx": BUTTON_TSX,
    "src/components/Button.stories.tsx": BUTTON_STORIES,
    "src/preview/main.tsx": PREVIEW_MAIN,
  };
  if (template === "starter") return base;
  // The component templates bring their own button, built on the component libraries.
  const shared = Object.entries(base).filter(([path]) => !path.startsWith("src/components/Button"));
  return { ...Object.fromEntries(shared), ...componentTemplateFiles(template, title) };
}
