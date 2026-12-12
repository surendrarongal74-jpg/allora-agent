/**
 * The component libraries generated web projects build on: which one to reach for, for what, and
 * exactly how to add it. Library names here are product data the agent and user pick by name, like
 * the integrations catalog. Package versions are pinned so a project scaffolds the same way on
 * every computer; bump them together with the templates that use them.
 */

export type ComponentLibraryId =
  | "shadcn-ui"
  | "radix-ui"
  | "lucide"
  | "magic-ui"
  | "react-bits"
  | "tremor";

export interface ComponentLibrary {
  id: ComponentLibraryId;
  name: string;
  /** What to use it for, in the words a request would use. */
  use: string;
  keywords: readonly string[];
  /** npm packages it needs, pinned exactly. */
  packages: Readonly<Record<string, string>>;
  /** How to add one item to a project, with `<item>` standing for its name. */
  add?: string;
  /** Items worth knowing by name. */
  items: readonly string[];
  docs: string;
}

const SHADCN_CLI = "shadcn@4.24.1";

export const COMPONENT_LIBRARIES: readonly ComponentLibrary[] = [
  {
    id: "shadcn-ui",
    name: "shadcn/ui",
    use: "Accessible app components whose source lives in the project: buttons, forms, dialogs, menus, tables, tabs, cards, toasts.",
    keywords: [
      "button",
      "form",
      "input",
      "dialog",
      "modal",
      "menu",
      "dropdown",
      "table",
      "tabs",
      "card",
      "toast",
      "select",
      "sheet",
      "sidebar",
      "navigation",
      "app",
      "ui",
    ],
    packages: {
      "class-variance-authority": "0.7.1",
      clsx: "2.1.1",
      "tailwind-merge": "3.7.3",
      "tw-animate-css": "1.4.0",
    },
    // The official registry only: third-party registries are added deliberately, item by item.
    add: `npx --yes ${SHADCN_CLI} add <item>`,
    items: [
      "button",
      "card",
      "input",
      "label",
      "dialog",
      "dropdown-menu",
      "tabs",
      "table",
      "sheet",
      "sonner",
      "form",
      "select",
      "sidebar",
    ],
    docs: "https://ui.shadcn.com/docs/components",
  },
  {
    id: "radix-ui",
    name: "Radix UI",
    use: "Unstyled accessible primitives (focus, keyboard, ARIA) under shadcn/ui, or directly for a custom widget.",
    keywords: [
      "accessible",
      "accessibility",
      "keyboard",
      "focus",
      "popover",
      "tooltip",
      "slider",
      "switch",
      "accordion",
      "primitive",
      "aria",
    ],
    packages: { "radix-ui": "1.8.4" },
    items: [
      "Slot",
      "Dialog",
      "Popover",
      "Tooltip",
      "Accordion",
      "Tabs",
      "Slider",
      "Switch",
      "DropdownMenu",
    ],
    docs: "https://www.radix-ui.com/primitives/docs/overview/introduction",
  },
  {
    id: "lucide",
    name: "Lucide",
    use: "Consistent line icons as React components; the default icon set for shadcn/ui.",
    keywords: ["icon", "icons", "glyph", "symbol", "arrow", "logo"],
    packages: { "lucide-react": "1.90.0" },
    items: ["ArrowRight", "Check", "ChevronDown", "Menu", "Search", "Settings", "Sparkles", "X"],
    docs: "https://lucide.dev/icons",
  },
  {
    id: "magic-ui",
    name: "Magic UI",
    use: "Animated marketing sections: marquees, animated beams, number tickers, shimmer buttons, bento grids, hero effects.",
    keywords: [
      "animated",
      "animation",
      "landing",
      "marketing",
      "hero",
      "marquee",
      "logos",
      "testimonials",
      "bento",
      "ticker",
      "shimmer",
      "section",
    ],
    packages: { motion: "15.0.2" },
    add: `npx --yes ${SHADCN_CLI} add "https://magicui.design/r/<item>.json"`,
    items: [
      "marquee",
      "number-ticker",
      "animated-beam",
      "bento-grid",
      "shimmer-button",
      "border-beam",
      "animated-gradient-text",
    ],
    docs: "https://magicui.design/docs",
  },
  {
    id: "react-bits",
    name: "React Bits",
    use: "Eye-catching text and background effects: split or blurred text reveals, gradients, particles, aurora backgrounds.",
    keywords: [
      "effect",
      "effects",
      "text",
      "reveal",
      "background",
      "aurora",
      "particles",
      "gradient",
      "glow",
      "visual",
      "hero",
    ],
    packages: { gsap: "3.15.1", "@gsap/react": "2.1.2" },
    add: `npx --yes ${SHADCN_CLI} add "https://reactbits.dev/r/<item>-TS-TW.json"`,
    items: ["SplitText", "BlurText", "GradientText", "ShinyText", "Aurora", "Particles"],
    docs: "https://reactbits.dev",
  },
  {
    id: "tremor",
    name: "Tremor",
    use: "Dashboard building blocks: KPI cards, area, bar and line charts, bar lists, trackers, built on Recharts.",
    keywords: [
      "dashboard",
      "chart",
      "charts",
      "graph",
      "kpi",
      "metric",
      "metrics",
      "analytics",
      "report",
      "data",
      "admin",
    ],
    packages: { recharts: "3.11.3", "tailwind-variants": "4.1.0" },
    items: ["AreaChart", "BarChart", "LineChart", "DonutChart", "BarList", "Tracker", "Card"],
    docs: "https://www.tremor.so/docs/getting-started/installation",
  },
];

export const WEB_PROJECT_TEMPLATES = ["starter", "ui", "landing", "dashboard"] as const;
export type WebProjectTemplateId = (typeof WEB_PROJECT_TEMPLATES)[number];

/** Which libraries each template comes with, preinstalled and configured. */
export const TEMPLATE_LIBRARIES: Readonly<
  Record<WebProjectTemplateId, readonly ComponentLibraryId[]>
> = {
  starter: [],
  ui: ["shadcn-ui", "radix-ui", "lucide"],
  landing: ["shadcn-ui", "radix-ui", "lucide", "magic-ui"],
  dashboard: ["shadcn-ui", "radix-ui", "lucide", "tremor"],
};

export function isWebProjectTemplate(value: unknown): value is WebProjectTemplateId {
  return WEB_PROJECT_TEMPLATES.includes(value as WebProjectTemplateId);
}

export function componentLibrary(id: ComponentLibraryId): ComponentLibrary {
  const library = COMPONENT_LIBRARIES.find((candidate) => candidate.id === id);
  if (!library) throw new Error(`Unknown component library ${id}`);
  return library;
}

/** Every pinned package a template's libraries need. */
export function templatePackages(template: WebProjectTemplateId): Record<string, string> {
  return Object.assign(
    {},
    ...TEMPLATE_LIBRARIES[template].map((id) => componentLibrary(id).packages),
  );
}

export interface CatalogMatch {
  library: ComponentLibraryId;
  name: string;
  use: string;
  /** Items whose names match the request, or the library's best known items. */
  items: string[];
  add?: string;
  packages: Readonly<Record<string, string>>;
  docs: string;
}

const words = (value: string) => value.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/**
 * Libraries that fit a request, best first. Items named in the request rank highest, then
 * keywords, then words of the library's description; ties keep catalog order.
 */
export function searchComponentCatalog(query: string, limit = 3): CatalogMatch[] {
  const asked = new Set(words(query));
  if (asked.size === 0) return [];
  const scored = COMPONENT_LIBRARIES.map((library, order) => {
    const items = library.items.filter((item) =>
      words(item.replace(/([a-z])([A-Z])/g, "$1 $2")).some((word) => asked.has(word)),
    );
    const keywordHits = library.keywords.filter((keyword) => asked.has(keyword)).length;
    const useHits = new Set(words(library.use).filter((word) => word.length > 3 && asked.has(word)))
      .size;
    return { library, order, items, score: items.length * 4 + keywordHits * 2 + useHits };
  });
  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, Math.max(1, limit))
    .map(({ library, items }) => ({
      library: library.id,
      name: library.name,
      use: library.use,
      items: items.length ? items : library.items.slice(0, 4),
      ...(library.add ? { add: library.add } : {}),
      packages: library.packages,
      docs: library.docs,
    }));
}
