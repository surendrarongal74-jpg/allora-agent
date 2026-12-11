import { describe, expect, it } from "vitest";
import {
  COMPONENT_LIBRARIES,
  searchComponentCatalog,
  TEMPLATE_LIBRARIES,
  templatePackages,
  WEB_PROJECT_TEMPLATES,
} from "./component-catalog.js";
import { searchInteractionPatterns } from "./interaction-patterns.js";
import { webProjectTemplate } from "./project-template.js";

const EXACT_VERSION = /^\d+\.\d+\.\d+$/;

describe("component catalog", () => {
  it("pins every package to an exact version", () => {
    for (const library of COMPONENT_LIBRARIES) {
      for (const [name, version] of Object.entries(library.packages)) {
        expect(version, `${library.id} ${name}`).toMatch(EXACT_VERSION);
      }
    }
  });

  it("ranks the library whose items the request names first", () => {
    expect(searchComponentCatalog("a dashboard with a bar chart and KPI cards")[0]?.library).toBe(
      "tremor",
    );
    const [sections] = searchComponentCatalog("a marquee of customer logos");
    expect(sections).toMatchObject({ library: "magic-ui", items: ["marquee"] });
    expect(searchComponentCatalog("settings icon")[0]?.library).toBe("lucide");
  });

  it("finds nothing for a request no library covers", () => {
    expect(searchComponentCatalog("")).toEqual([]);
    expect(searchComponentCatalog("zzz qqq")).toEqual([]);
  });
});

describe("interaction patterns", () => {
  it("suggests the pattern whose name and keywords the request uses", () => {
    expect(searchInteractionPatterns("hold to confirm before delete")[0]?.id).toBe(
      "hold-to-confirm",
    );
    expect(searchInteractionPatterns("zzz")).toEqual([]);
  });
});

describe("project templates", () => {
  it("installs exactly the pinned packages of the template's libraries", () => {
    for (const template of WEB_PROJECT_TEMPLATES) {
      const manifest = JSON.parse(webProjectTemplate("demo", "Demo", template)["package.json"]!);
      const { react, "react-dom": reactDom, ...rest } = manifest.dependencies;
      expect([react, reactDom]).toEqual(["^19.3.0", "^19.3.0"]);
      expect(rest, template).toEqual(templatePackages(template));
    }
  });

  it("keeps the starter free of component libraries", () => {
    const files = webProjectTemplate("demo", "Demo", "starter");
    expect(TEMPLATE_LIBRARIES.starter).toEqual([]);
    expect(files["components.json"]).toBeUndefined();
    expect(files["src/components/Button.tsx"]).toBeDefined();
  });

  it("gives every component template a registry config, its own button and a story per component", () => {
    for (const template of WEB_PROJECT_TEMPLATES.filter((id) => id !== "starter")) {
      const files = webProjectTemplate("demo", "Demo", template);
      expect(JSON.parse(files["components.json"]!).aliases.ui).toBe("@/components/ui");
      expect(files["src/components/Button.tsx"]).toBeUndefined();
      const components = Object.keys(files).filter(
        (path) => path.startsWith("src/components/") && !path.endsWith(".stories.tsx"),
      );
      for (const component of components) {
        expect(files[component.replace(/\.tsx$/, ".stories.tsx")], component).toBeDefined();
      }
      for (const library of TEMPLATE_LIBRARIES[template]) {
        for (const name of Object.keys(
          COMPONENT_LIBRARIES.find((l) => l.id === library)!.packages,
        )) {
          const imported = Object.values(files).some(
            (source) => source.includes(`from "${name}`) || source.includes(`@import "${name}`),
          );
          if (name !== "tailwind-variants") expect(imported, `${template} uses ${name}`).toBe(true);
        }
      }
    }
  });

  it("escapes the title into the page", () => {
    const app = webProjectTemplate("demo", 'Say "hi" {now}', "landing")["src/App.tsx"]!;
    expect(app).toContain('text={"Say \\"hi\\" {now}"}');
  });
});
