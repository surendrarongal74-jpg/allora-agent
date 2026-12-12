import type { VerificationNext } from "@rakazo/core/web-projects";

/** The workflow web_project returns for its guide action. */
export const WEB_PROJECT_GUIDE = `# Building a web app

Work in a loop: plan, design, change, look, check, and repeat until the page is both correct and striking.

1. Plan. Restate what the app must do and which pages and components it needs. Keep a short task list and update it as you go.
2. Design. Before any code, write a short brief in design.md (see Art direction) and build to it.
3. Start. web_project scaffold creates a React app with utility CSS classes and a component preview. Pick its template: ui for apps (the default), landing for marketing pages, dashboard for data views, starter only when the user wants no component libraries. For an existing app, work in its folder. Set the brief's fonts and palette in src/index.css first.
4. Change. Prefer web_project edit (find and replace across files, applied as one change and saved as a checkpoint). write_file is fine for new files. Add a *.stories.tsx file beside each reusable component, exporting one example per state (\`export default { title, component }\`, \`export const Primary = { args: {...} }\`).
5. Look. web_project preview starts the dev server and returns its URL. Open it with the page browser and take screenshots at about 1440 and 390 pixels wide. Judge them as a design director against the brief: does the hero stop you, is the hierarchy clear at a glance, does every section look intended rather than default? Name the three weakest spots, fix them, and look again. The server reloads on every edit.
6. Check. web_project_verify runs the checks from inside the computer. Read every failure, fix the cause in code, and verify again. Stop only when the verdict is passed, or when next is stop: then tell the user what still fails and why.
7. Undo. If a change made things worse, web_project history and restore roll back to a checkpoint; restoring is itself a checkpoint, so it can be undone too.

## Art direction

The brief decides, in a few lines each:
- Concept: the feeling, drawn from the subject and audience (a bakery is warm and tactile, a security tool precise and calm), and one signature idea the page is remembered by, such as an oversized type lockup, an editorial grid, a product shot breaking the frame or a scroll-driven reveal.
- Type: a display face with character paired with a readable text face, added with Fontsource. A real scale: the hero headline at least three times body size, with tight leading and tracking on large type.
- Color: a palette built for this brand, set as the theme tokens: background, ink, one confident accent and muted tones, with contrast that passes.
- Layout: varied rhythm on one grid. Mix full-bleed, split, asymmetric and dense sections instead of a centered heading, subline and card grid every time, with generous whitespace.
- Imagery: the real images the page needs (product, people, place, texture), made before building so the layout is designed around them.

Avoid the tells of a generated page: emoji as icons (use the icon library), a gradient blob or empty box where the hero image belongs, Inter, Roboto or the system font as the only face, a purple-to-blue gradient as the brand, rows of identical cards each with a colored icon square, slogans like "Build. Deploy. Scale.", inline style attributes, and placeholder comments or copy.

## Components

The ui, landing and dashboard templates own their components in src/components/ui, built on accessible primitives, with line icons and a theme of semantic color tokens in src/index.css. Style with the tokens (bg-primary, text-muted-foreground, border) rather than raw colors, so the theme stays consistent.

Before writing a component by hand, call web_project components with what the page needs. It names the library and items that fit and the command that adds one; run that command in the project folder, then import the component. Commands from community registries add third-party code: read what they added. A pattern in the answer is an idea with no code: build it yourself from its description, with motion and utility classes, keeping it keyboard usable and still under reduced motion. Give each new component a story.

## From a screenshot or design

When the user gives an image of what to build:
1. Save it in the project (for example reference.png) and look at it closely: layout, spacing, colors, type sizes, copy, images.
2. Write the page to match it, using real text from the image and utility classes for layout.
3. Verify with checks including "visual" and reference set to the image. The result scores how closely the render matches and names the areas that differ most; the diff image marks them in red. Fix those areas and verify again until it meets the threshold.

## Editing what the user points at

When the user describes an element on the page ("make the signup button bigger"):
1. web_project_visual_edit add_ids once, so every element carries a source id.
2. find with words from the element's text or classes to get its id, file and line.
3. edit with add_classes, remove_classes, attributes or text. The change is written to the source and saved as a checkpoint; the preview reloads.
4. remove_ids before the app ships.

Never call the work done because the code was written. It is done when verification passes and the screenshots meet the brief.`;

const NEXT_STEPS: Record<VerificationNext, string> = {
  done: "All requested checks passed. Report what you built and verified.",
  fix: "Fix the causes of these failures in code, then verify again.",
  complete_checks:
    "Some checks could not run. Fix what stopped them (the app not answering, a missing tool), or tell the user which checks could not run.",
  stop: "The attempts are used up. Stop and tell the user what still fails and what you tried.",
};

export function verificationNextStep(next: VerificationNext): string {
  return NEXT_STEPS[next];
}
