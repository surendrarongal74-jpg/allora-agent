import type { DesignIssue } from "@rakazo/contracts/web-projects";
import { THEME_CSS } from "./component-templates.js";

export type SourceFile = { path: string; content: string };

/** Faces every browser or template already ships, so a page using only these chose nothing. */
const DEFAULT_FACES = new Set([
  "inter",
  "roboto",
  "arial",
  "helvetica",
  "helvetica neue",
  "segoe ui",
  "system-ui",
  "-apple-system",
  "blinkmacsystemfont",
  "ui-sans-serif",
  "ui-serif",
  "ui-monospace",
  "sans-serif",
  "serif",
  "monospace",
  "apple color emoji",
  "segoe ui emoji",
  "segoe ui symbol",
  "noto color emoji",
]);

const MARKUP_FILE = /\.(tsx|jsx|html)$/;
const STYLE_FILE = /\.(css|html)$/;
const EMOJI = /\p{Emoji_Presentation}/u;
const PLACEHOLDER = /lorem ipsum|\b(will go|goes) here\b|your (text|title|content|image) here/i;
const HTML_STYLE_ATTRIBUTE =
  /\sstyle="[^"]*\b(color|background|font|padding|margin|border|width|height)\b/;
const JSX_STATIC_STYLE =
  /style=\{\{[^}]*\b(color|background\w*|font\w*|padding\w*|margin\w*|border\w*|width|height)\s*:\s*["'`#\d]/;

function rootToken(css: string, name: string): string | undefined {
  const root = /:root\s*\{([^}]*)\}/.exec(css)?.[1];
  return root ? new RegExp(`${name}\\s*:\\s*([^;]+);`).exec(root)?.[1]?.trim() : undefined;
}

const TEMPLATE_PRIMARY = rootToken(THEME_CSS, "--primary");
const TEMPLATE_ACCENT = rootToken(THEME_CSS, "--accent");

function fontFaces(files: readonly SourceFile[]): string[] {
  const faces: string[] = [];
  for (const { content } of files) {
    for (const match of content.matchAll(/(?:font-family|--font-[\w-]+)\s*:\s*([^;}"]+)/g)) {
      for (const face of match[1]!.split(",")) faces.push(face);
    }
    for (const match of content.matchAll(/@fontsource(?:-variable)?\/([\w-]+)/g)) {
      faces.push(match[1]!.replaceAll("-", " "));
    }
    for (const match of content.matchAll(/fonts\.googleapis\.com\/css2?\?family=([^&:"']+)/g)) {
      faces.push(decodeURIComponent(match[1]!.replaceAll("+", " ")));
    }
  }
  return faces
    .map((face) =>
      face
        .trim()
        .replace(/^["']|["']$/g, "")
        .toLowerCase(),
    )
    .filter((face) => face && !/^(var\(|\d|inherit|initial|unset)/.test(face));
}

/**
 * Source patterns that make a generated page look like a template rather than a design: emoji in
 * place of icons, styles hard-coded inline, the template's untouched theme, no chosen typeface,
 * and leftover placeholders. Each issue names where it is so the next edit can fix it.
 */
export function lintDesign(files: readonly SourceFile[]): DesignIssue[] {
  const issues: DesignIssue[] = [];
  for (const { path, content } of files) {
    const lines = content.split("\n");
    lines.forEach((line, index) => {
      const at = { file: path, line: index + 1 };
      if (MARKUP_FILE.test(path) && EMOJI.test(line)) {
        issues.push({
          rule: "emoji-icon",
          ...at,
          message: "An emoji stands in for an icon or decoration. Use the icon library instead.",
        });
      }
      if (
        (path.endsWith(".html") && HTML_STYLE_ATTRIBUTE.test(line)) ||
        (/\.(tsx|jsx)$/.test(path) && JSX_STATIC_STYLE.test(line))
      ) {
        issues.push({
          rule: "inline-style",
          ...at,
          message: "A fixed style is written inline. Move it to classes and theme tokens.",
        });
      }
      if (PLACEHOLDER.test(line)) {
        issues.push({
          rule: "placeholder",
          ...at,
          message: "Placeholder text or a stub is left in. Replace it with the real content.",
        });
      }
    });
  }
  const theme = files.find((file) => file.path.endsWith("src/index.css"));
  if (
    theme &&
    TEMPLATE_PRIMARY &&
    rootToken(theme.content, "--primary") === TEMPLATE_PRIMARY &&
    rootToken(theme.content, "--accent") === TEMPLATE_ACCENT
  ) {
    issues.push({
      rule: "default-theme",
      file: theme.path,
      message:
        "The theme still has the template's neutral colors. Set a palette for this brand in the tokens.",
    });
  }
  const styles = files.filter((file) => STYLE_FILE.test(file.path) || MARKUP_FILE.test(file.path));
  if (styles.length && fontFaces(styles).every((face) => DEFAULT_FACES.has(face))) {
    issues.push({
      rule: "default-font",
      message:
        "No typeface was chosen beyond Inter, Roboto or the system font. Add a display face with character and a readable text face.",
    });
  }
  return issues;
}
