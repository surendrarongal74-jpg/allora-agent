export type TextEdit = { find: string; replace: string };

/** Read a model's edit list, or say what is wrong with it. */
export function parseTextEdits(value: unknown, max: number): TextEdit[] | string {
  if (!Array.isArray(value) || value.length === 0) return "edits must be a non-empty list.";
  if (value.length > max) return `Send at most ${max} edits at once.`;
  const edits: TextEdit[] = [];
  for (const [index, item] of value.entries()) {
    const edit = item as Partial<TextEdit> | null;
    if (typeof edit?.find !== "string" || typeof edit.replace !== "string") {
      return `Edit ${index + 1}: needs find and replace strings.`;
    }
    edits.push({ find: edit.find, replace: edit.replace });
  }
  return edits;
}

/**
 * All edits or none: each `find` must occur exactly once in the result of the edits before it.
 * `where` names the text in errors ("the page", "src/App.tsx").
 */
export function applyTextEdits(
  source: string,
  edits: readonly TextEdit[],
  where: string,
): { ok: true; source: string } | { ok: false; error: string } {
  let next = source;
  for (const [index, edit] of edits.entries()) {
    const label = `Edit ${index + 1}`;
    if (!edit.find) return { ok: false, error: `${label}: find is empty.` };
    const at = next.indexOf(edit.find);
    if (at === -1) return { ok: false, error: `${label}: find text was not found in ${where}.` };
    if (next.indexOf(edit.find, at + 1) !== -1) {
      return {
        ok: false,
        error: `${label}: find text occurs more than once; include more surrounding text.`,
      };
    }
    next = next.slice(0, at) + edit.replace + next.slice(at + edit.find.length);
  }
  return { ok: true, source: next };
}
