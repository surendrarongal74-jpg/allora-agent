/**
 * Maps rendered elements back to the JSX that made them. Each intrinsic element (`div`, `button`,
 * ...) gets a stable `data-allora-id` attribute in its source, so an element picked in the preview
 * names exactly one place in one file, and a visual edit (classes, attributes, text) patches that
 * place. Ids live in the source rather than in line numbers, so they survive edits elsewhere.
 *
 * The scanner understands JSX tags, attributes, children, strings, template literals and comments.
 * It does not parse regular expression literals: a quote or `<` inside one can hide the tags after
 * it from the scan (they are then left alone, never corrupted).
 */

export const SOURCE_ID_ATTRIBUTE = "data-allora-id";

type Attribute = {
  name: string;
  /** From the whitespace before the name to the end of the value. */
  start: number;
  end: number;
  value:
    | { kind: "string"; start: number; end: number; text: string }
    | { kind: "expression"; start: number; end: number }
    | { kind: "none" };
};

export type JsxTag = {
  name: string;
  start: number;
  nameEnd: number;
  /** Index just past the `>` of the opening tag. */
  openEnd: number;
  selfClosing: boolean;
  attributes: Attribute[];
  /** For an element with children: where they start and where `</name>` starts. */
  children?: { start: number; end: number; textOnly: boolean };
};

const NAME_CHAR = /[A-Za-z0-9_.:-]/;
const SPACE = /\s/;
const JSX_AFTER = new Set(["(", ",", "=", ":", "?", "{", "[", "!", "&", "|", ";", ">", "}"]);
const JSX_AFTER_WORDS = ["return", "yield", "default", "case", "await"];

class ParseFailure extends Error {}

class Scanner {
  readonly tags: JsxTag[] = [];
  constructor(readonly source: string) {}

  private skipComment(at: number): number | undefined {
    const { source } = this;
    if (source[at] !== "/") return undefined;
    if (source[at + 1] === "/") {
      const end = source.indexOf("\n", at);
      return end === -1 ? source.length : end;
    }
    if (source[at + 1] === "*") {
      const end = source.indexOf("*/", at + 2);
      if (end === -1) throw new ParseFailure("unclosed comment");
      return end + 2;
    }
    return undefined;
  }

  private skipString(at: number): number {
    const { source } = this;
    const quote = source[at];
    for (let i = at + 1; i < source.length; i += 1) {
      if (source[i] === "\\") i += 1;
      else if (source[i] === quote) return i + 1;
      else if (source[i] === "\n") throw new ParseFailure("unclosed string");
    }
    throw new ParseFailure("unclosed string");
  }

  private skipTemplate(at: number): number {
    const { source } = this;
    for (let i = at + 1; i < source.length; i += 1) {
      if (source[i] === "\\") i += 1;
      else if (source[i] === "`") return i + 1;
      else if (source[i] === "$" && source[i + 1] === "{") i = this.code(i + 2, "}") - 1;
    }
    throw new ParseFailure("unclosed template");
  }

  private startsJsx(at: number): boolean {
    const { source } = this;
    const next = source[at + 1] ?? "";
    if (!/[A-Za-z>]/.test(next)) return false;
    let back = at - 1;
    while (back >= 0 && SPACE.test(source[back]!)) back -= 1;
    if (back < 0) return true;
    const previous = source[back]!;
    if (JSX_AFTER.has(previous)) return true;
    const before = source.slice(Math.max(0, back - 8), back + 1);
    return JSX_AFTER_WORDS.some(
      (word) =>
        before.endsWith(word) &&
        !/[A-Za-z0-9_$]/.test(before[before.length - word.length - 1] ?? ""),
    );
  }

  /** Scan code from `at` until `close` at depth zero (or the end), returning the index after it. */
  code(at: number, close?: string): number {
    const { source } = this;
    let depth = 0;
    for (let i = at; i < source.length; i += 1) {
      const char = source[i]!;
      const afterComment = this.skipComment(i);
      if (afterComment !== undefined) {
        i = afterComment - 1;
        continue;
      }
      if (char === '"' || char === "'") i = this.skipString(i) - 1;
      else if (char === "`") i = this.skipTemplate(i) - 1;
      else if (char === "<" && this.startsJsx(i)) {
        const end = this.tryElement(i);
        if (end !== undefined) i = end - 1;
      } else if (char === "{" || char === "(" || char === "[") depth += 1;
      else if (char === "}" || char === ")" || char === "]") {
        if (depth === 0 && char === close) return i + 1;
        depth -= 1;
      }
    }
    if (close) throw new ParseFailure(`missing ${close}`);
    return source.length;
  }

  /** An element starting at `<`, or undefined when what follows is not JSX after all. */
  private tryElement(at: number): number | undefined {
    const tagCount = this.tags.length;
    try {
      return this.element(at);
    } catch (error) {
      if (!(error instanceof ParseFailure)) throw error;
      this.tags.length = tagCount;
      return undefined;
    }
  }

  private element(at: number): number {
    const { source } = this;
    let i = at + 1;
    if (source[i] === ">") return this.children(i + 1, "").end;
    const nameStart = i;
    while (i < source.length && NAME_CHAR.test(source[i]!)) i += 1;
    const name = source.slice(nameStart, i);
    if (!name) throw new ParseFailure("no tag name");
    const tag: JsxTag = {
      name,
      start: at,
      nameEnd: i,
      openEnd: -1,
      selfClosing: false,
      attributes: [],
    };
    this.tags.push(tag);
    while (true) {
      const attributeStart = i;
      while (i < source.length && SPACE.test(source[i]!)) i += 1;
      const afterComment = this.skipComment(i);
      if (afterComment !== undefined) {
        i = afterComment;
        continue;
      }
      if (i >= source.length) throw new ParseFailure("unclosed tag");
      if (source[i] === "/" && source[i + 1] === ">") {
        tag.selfClosing = true;
        tag.openEnd = i + 2;
        return tag.openEnd;
      }
      if (source[i] === ">") {
        tag.openEnd = i + 1;
        break;
      }
      if (source[i] === "{") {
        i = this.code(i + 1, "}");
        continue;
      }
      const attrNameStart = i;
      while (i < source.length && /[A-Za-z0-9_:.-]/.test(source[i]!)) i += 1;
      if (i === attrNameStart) throw new ParseFailure("bad attribute");
      const attribute: Attribute = {
        name: source.slice(attrNameStart, i),
        start: attributeStart,
        end: i,
        value: { kind: "none" },
      };
      let j = i;
      while (j < source.length && SPACE.test(source[j]!)) j += 1;
      if (source[j] === "=") {
        j += 1;
        while (j < source.length && SPACE.test(source[j]!)) j += 1;
        if (source[j] === '"' || source[j] === "'") {
          const close = source.indexOf(source[j]!, j + 1);
          if (close === -1) throw new ParseFailure("unclosed attribute");
          attribute.value = {
            kind: "string",
            start: j,
            end: close + 1,
            text: source.slice(j + 1, close),
          };
          i = close + 1;
        } else if (source[j] === "{") {
          i = this.code(j + 1, "}");
          attribute.value = { kind: "expression", start: j, end: i };
        } else if (source[j] === "<") {
          const end = this.element(j);
          attribute.value = { kind: "expression", start: j, end };
          i = end;
        } else throw new ParseFailure("bad attribute value");
      }
      attribute.end = i;
      tag.attributes.push(attribute);
    }
    const children = this.children(tag.openEnd, name);
    tag.children = { start: tag.openEnd, end: children.closeStart, textOnly: children.textOnly };
    return children.end;
  }

  private children(
    at: number,
    name: string,
  ): { end: number; closeStart: number; textOnly: boolean } {
    const { source } = this;
    let textOnly = true;
    for (let i = at; i < source.length; i += 1) {
      const char = source[i]!;
      if (char === "<" && source[i + 1] === "/") {
        const close = source.indexOf(">", i);
        if (close === -1 || source.slice(i + 2, close).trim() !== name) {
          throw new ParseFailure("mismatched closing tag");
        }
        return { end: close + 1, closeStart: i, textOnly };
      }
      if (char === "<") {
        textOnly = false;
        i = this.element(i) - 1;
      } else if (char === "{") {
        textOnly = false;
        i = this.code(i + 1, "}") - 1;
      }
    }
    throw new ParseFailure("unclosed element");
  }
}

/** Every JSX opening tag in a TSX or JSX file, in source order. */
export function scanJsxTags(source: string): JsxTag[] {
  const scanner = new Scanner(source);
  try {
    scanner.code(0);
  } catch (error) {
    if (!(error instanceof ParseFailure)) throw error;
  }
  return scanner.tags.sort((a, b) => a.start - b.start);
}

function isIntrinsic(tag: JsxTag): boolean {
  return /^[a-z][a-z0-9-]*$/.test(tag.name);
}

function idOf(tag: JsxTag): string | undefined {
  const attribute = tag.attributes.find((entry) => entry.name === SOURCE_ID_ATTRIBUTE);
  return attribute?.value.kind === "string" ? attribute.value.text : undefined;
}

/** A 32-bit FNV-1a hash: stable across runs and machines, not for security. */
export function stableHash(text: string): number {
  let hash = 0x811c9dc5;
  for (const char of text) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/** A short stable prefix per file, so ids from different files never collide. */
export function sourceIdPrefix(filePath: string): string {
  return stableHash(filePath).toString(36).padStart(7, "0").slice(0, 6);
}

type Splice = { start: number; end: number; text: string };

function applySplices(source: string, splices: Splice[]): string {
  let next = source;
  for (const splice of [...splices].sort((a, b) => b.start - a.start)) {
    next = next.slice(0, splice.start) + splice.text + next.slice(splice.end);
  }
  return next;
}

/** Give every intrinsic element without an id one. Elements that already have one keep it. */
export function instrumentJsxSource(
  source: string,
  filePath: string,
): { source: string; added: number } {
  const tags = scanJsxTags(source).filter(isIntrinsic);
  const taken = new Set(tags.map(idOf).filter((id): id is string => id !== undefined));
  const prefix = sourceIdPrefix(filePath);
  let counter = 0;
  const splices: Splice[] = [];
  for (const tag of tags) {
    if (idOf(tag) !== undefined) continue;
    let id: string;
    do {
      counter += 1;
      id = `${prefix}-${counter}`;
    } while (taken.has(id));
    taken.add(id);
    splices.push({ start: tag.nameEnd, end: tag.nameEnd, text: ` ${SOURCE_ID_ATTRIBUTE}="${id}"` });
  }
  return { source: applySplices(source, splices), added: splices.length };
}

/** Remove every source id, for a build that ships without them. */
export function stripSourceIds(source: string): string {
  const splices = scanJsxTags(source).flatMap((tag) =>
    tag.attributes
      .filter((attribute) => attribute.name === SOURCE_ID_ATTRIBUTE)
      .map((attribute) => ({ start: attribute.start, end: attribute.end, text: "" })),
  );
  return applySplices(source, splices);
}

export type ElementEdit = {
  /** Replaces the element's text. Only for an element whose children are plain text. */
  text?: string;
  addClasses?: string[];
  removeClasses?: string[];
  /** Attribute values to set; null removes the attribute. */
  attributes?: Record<string, string | null>;
};

export class ElementEditError extends Error {}

const PROTECTED_ATTRIBUTES = new Set([SOURCE_ID_ATTRIBUTE, "className", "class", "key", "ref"]);
const ATTRIBUTE_NAME = /^[A-Za-z_:][A-Za-z0-9_:.-]*$/;

function quoteAttribute(value: string): string {
  return `"${value.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}"`;
}

function jsxText(value: string): string {
  return /[{}<>]/.test(value) ? `{${JSON.stringify(value)}}` : value;
}

/** Find the one element carrying this id, or say why it cannot be edited. */
export function findElementById(source: string, id: string): JsxTag {
  const matches = scanJsxTags(source).filter((tag) => idOf(tag) === id);
  if (matches.length === 0)
    throw new ElementEditError(`No element has ${SOURCE_ID_ATTRIBUTE}="${id}" in this file.`);
  if (matches.length > 1)
    throw new ElementEditError(`${matches.length} elements share ${SOURCE_ID_ATTRIBUTE}="${id}".`);
  return matches[0]!;
}

/** Patch one element's classes, attributes or text in its source; everything else is untouched. */
export function applyElementEdit(source: string, id: string, edit: ElementEdit): string {
  const tag = findElementById(source, id);
  const splices: Splice[] = [];
  const idAttribute = tag.attributes.find((attribute) => attribute.name === SOURCE_ID_ATTRIBUTE)!;
  if (edit.addClasses?.length || edit.removeClasses?.length) {
    const classAttribute = tag.attributes.find(
      (attribute) => attribute.name === "className" || attribute.name === "class",
    );
    const remove = new Set(edit.removeClasses ?? []);
    if (!classAttribute) {
      const classes = (edit.addClasses ?? []).filter((name) => !remove.has(name));
      if (classes.length) {
        splices.push({
          start: idAttribute.end,
          end: idAttribute.end,
          text: ` className=${quoteAttribute(classes.join(" "))}`,
        });
      }
    } else if (classAttribute.value.kind !== "string") {
      throw new ElementEditError(
        "This element's classes are computed in code; edit that code instead.",
      );
    } else {
      const current = classAttribute.value.text.split(/\s+/).filter(Boolean);
      const kept = current.filter((name) => !remove.has(name));
      for (const name of edit.addClasses ?? []) if (!kept.includes(name)) kept.push(name);
      splices.push({
        start: classAttribute.value.start,
        end: classAttribute.value.end,
        text: quoteAttribute(kept.join(" ")),
      });
    }
  }
  for (const [name, value] of Object.entries(edit.attributes ?? {})) {
    if (!ATTRIBUTE_NAME.test(name) || PROTECTED_ATTRIBUTES.has(name)) {
      throw new ElementEditError(`Attribute ${name} cannot be set here.`);
    }
    const existing = tag.attributes.find((attribute) => attribute.name === name);
    if (existing && existing.value.kind === "expression") {
      throw new ElementEditError(`Attribute ${name} is computed in code; edit that code instead.`);
    }
    if (value === null) {
      if (existing) splices.push({ start: existing.start, end: existing.end, text: "" });
    } else if (existing) {
      splices.push({
        start: existing.start,
        end: existing.end,
        text: ` ${name}=${quoteAttribute(value)}`,
      });
    } else {
      splices.push({
        start: idAttribute.end,
        end: idAttribute.end,
        text: ` ${name}=${quoteAttribute(value)}`,
      });
    }
  }
  if (edit.text !== undefined) {
    if (!tag.children) throw new ElementEditError("This element has no children to hold text.");
    if (!tag.children.textOnly) {
      throw new ElementEditError(
        "This element holds other elements or code; edit the child that shows the text.",
      );
    }
    const inner = source.slice(tag.children.start, tag.children.end);
    const leading = inner.match(/^\s*/)![0];
    const trailing = inner.slice(leading.length).match(/\s*$/)![0];
    splices.push({
      start: tag.children.start + leading.length,
      end: tag.children.end - trailing.length,
      text: jsxText(edit.text),
    });
  }
  return applySplices(source, splices);
}

export type SourceElement = {
  id: string;
  line: number;
  tag: string;
  classes: string;
  text: string;
};

/** Every element with a source id, with what a person would recognize it by. */
export function listSourceElements(source: string): SourceElement[] {
  return scanJsxTags(source).flatMap((tag) => {
    const id = idOf(tag);
    if (id === undefined) return [];
    const classAttribute = tag.attributes.find(
      (attribute) => attribute.name === "className" || attribute.name === "class",
    );
    const text =
      tag.children?.textOnly === true
        ? source.slice(tag.children.start, tag.children.end).replace(/\s+/g, " ").trim()
        : "";
    return [
      {
        id,
        line: source.slice(0, tag.start).split("\n").length,
        tag: tag.name,
        classes: classAttribute?.value.kind === "string" ? classAttribute.value.text : "",
        text: text.slice(0, 120),
      },
    ];
  });
}
