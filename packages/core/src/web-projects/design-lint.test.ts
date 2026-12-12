import { expect, it } from "vitest";
import { THEME_CSS } from "./component-templates.js";
import { lintDesign } from "./design-lint.js";

const BRAND_THEME = `@import "@fontsource/fraunces";
:root {
  --primary: oklch(0.55 0.18 35);
  --accent: oklch(0.92 0.05 80);
  --font-display: "Fraunces", serif;
  --font-sans: "Inter", sans-serif;
}`;

const designed = [
  { path: "src/index.css", content: BRAND_THEME },
  {
    path: "src/App.tsx",
    content: `<h1 className="font-display text-7xl">Bread worth the wait</h1>`,
  },
];

function rules(files: Parameters<typeof lintDesign>[0]) {
  return lintDesign(files).map((issue) => issue.rule);
}

it("passes a page with its own palette, a chosen display face and no template tells", () => {
  expect(lintDesign(designed)).toEqual([]);
});

it("flags emoji used as icons with the file and line", () => {
  const issues = lintDesign([
    designed[0]!,
    { path: "src/Features.tsx", content: `<div>\n  <span>🤖</span>\n</div>` },
  ]);
  expect(issues).toEqual([
    expect.objectContaining({ rule: "emoji-icon", file: "src/Features.tsx", line: 2 }),
  ]);
});

it("flags fixed inline styles but not motion values bound inline", () => {
  expect(
    rules([
      designed[0]!,
      { path: "src/Hero.tsx", content: `<div style={{ background: "#3B82F6", width: 400 }} />` },
      { path: "src/Reveal.tsx", content: `<motion.div style={{ opacity, y }} />` },
    ]),
  ).toEqual(["inline-style"]);
});

it("flags leftover placeholder stubs", () => {
  expect(
    rules([
      designed[0]!,
      { path: "index.html", content: "<!-- Hero illustration will go here -->" },
    ]),
  ).toEqual(["placeholder"]);
});

it("flags the template's untouched theme and a page with only default faces", () => {
  expect(rules([{ path: "src/index.css", content: THEME_CSS }])).toEqual([
    "default-theme",
    "default-font",
  ]);
});
