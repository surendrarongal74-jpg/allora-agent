import { describe, expect, it } from "vitest";
import { WEB_PROJECT_TEMPLATES } from "./component-catalog.js";
import {
  applyElementEdit,
  ElementEditError,
  instrumentJsxSource,
  listSourceElements,
  scanJsxTags,
  sourceIdPrefix,
  stripSourceIds,
} from "./jsx-source-ids.js";
import { webProjectTemplate } from "./project-template.js";

const APP = `import { useState } from "react";
// <div> in a comment is not an element
const label = "<span>not jsx</span>";
export function App({ items }: { items: string[] }) {
  const [open, setOpen] = useState<boolean>(false);
  const big = items.length > 3 && items.length < 10;
  return (
    <main className="p-4">
      <h1 className="text-xl font-bold">Hello</h1>
      <Button onClick={() => setOpen(!open)}>{open ? <b>Close</b> : "Open"}</Button>
      {items.map((item) => (
        <p key={item} title={\`item \${item}\`}>{item}</p>
      ))}
      <img src="/logo.svg" alt="" />
    </main>
  );
}
`;

describe("scanJsxTags", () => {
  it("finds elements in markup, expressions and attributes, and nothing in strings, comments or generics", () => {
    expect(scanJsxTags(APP).map((tag) => tag.name)).toEqual([
      "main",
      "h1",
      "Button",
      "b",
      "p",
      "img",
    ]);
  });
});

describe("instrumentJsxSource", () => {
  it("gives each intrinsic element a stable id and leaves components alone", () => {
    const { source, added } = instrumentJsxSource(APP, "src/App.tsx");
    const prefix = sourceIdPrefix("src/App.tsx");
    expect(added).toBe(5);
    expect(source).toContain(`<main data-allora-id="${prefix}-1" className="p-4">`);
    expect(source).toContain(`<img data-allora-id="${prefix}-5" src="/logo.svg" alt="" />`);
    expect(source).toContain("<Button onClick=");
    expect(source).toContain('const label = "<span>not jsx</span>";');
  });

  it("keeps existing ids and never reuses one", () => {
    const once = instrumentJsxSource(APP, "src/App.tsx").source;
    expect(instrumentJsxSource(once, "src/App.tsx")).toEqual({ source: once, added: 0 });
    const withNew = once.replace("<img", "<hr />\n      <img");
    const again = instrumentJsxSource(withNew, "src/App.tsx");
    expect(again.added).toBe(1);
    expect(again.source).toContain(`<hr data-allora-id="${sourceIdPrefix("src/App.tsx")}-6" />`);
  });

  it("round-trips through strip", () => {
    expect(stripSourceIds(instrumentJsxSource(APP, "src/App.tsx").source)).toBe(APP);
  });

  it("parses every file of every project template", () => {
    for (const template of WEB_PROJECT_TEMPLATES) {
      for (const [path, source] of Object.entries(webProjectTemplate("demo", "Demo", template))) {
        if (!path.endsWith(".tsx")) continue;
        const { source: instrumented, added } = instrumentJsxSource(source, path);
        expect(stripSourceIds(instrumented), `${template} ${path}`).toBe(source);
        if (path === "src/App.tsx") expect(added, `${template} ${path}`).toBeGreaterThan(0);
      }
    }
    expect(
      instrumentJsxSource(webProjectTemplate("demo", "Demo")["src/App.tsx"]!, "src/App.tsx").added,
    ).toBe(4);
  });
});

describe("applyElementEdit", () => {
  const source = instrumentJsxSource(APP, "src/App.tsx").source;
  const [main, h1, , p, img] = listSourceElements(source);

  it("lists elements with their line, classes and text", () => {
    expect(h1).toMatchObject({ line: 9, tag: "h1", classes: "text-xl font-bold", text: "Hello" });
  });

  it("adds and removes classes in place", () => {
    const next = applyElementEdit(source, h1!.id, {
      addClasses: ["text-3xl"],
      removeClasses: ["text-xl"],
    });
    expect(next).toContain(
      `<h1 data-allora-id="${h1!.id}" className="font-bold text-3xl">Hello</h1>`,
    );
    expect(next.replace("font-bold text-3xl", "text-xl font-bold")).toBe(source);
  });

  it("adds a class attribute to an element without one", () => {
    const next = applyElementEdit(source, img!.id, { addClasses: ["h-8"] });
    expect(next).toContain(`<img data-allora-id="${img!.id}" className="h-8" src="/logo.svg"`);
  });

  it("replaces plain text and escapes text JSX would read as code", () => {
    expect(applyElementEdit(source, h1!.id, { text: "Welcome back" })).toContain(
      ">Welcome back</h1>",
    );
    expect(applyElementEdit(source, h1!.id, { text: "Use {braces}" })).toContain(
      '>{"Use {braces}"}</h1>',
    );
  });

  it("sets, quotes and removes attributes", () => {
    const set = applyElementEdit(source, img!.id, { attributes: { alt: 'Our "logo"', src: null } });
    expect(set).toContain(`<img data-allora-id="${img!.id}" alt="Our &quot;logo&quot;" />`);
  });

  it("refuses edits it cannot make safely", () => {
    expect(() => applyElementEdit(source, main!.id, { text: "x" })).toThrow(ElementEditError);
    expect(() => applyElementEdit(source, p!.id, { attributes: { title: "x" } })).toThrow(
      /computed/,
    );
    expect(() => applyElementEdit(source, img!.id, { attributes: { key: "x" } })).toThrow(
      ElementEditError,
    );
    expect(() => applyElementEdit(source, "zzzz-9", { text: "x" })).toThrow(/No element/);
  });
});
