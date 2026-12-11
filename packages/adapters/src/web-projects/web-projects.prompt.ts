import type { VerificationNext } from "@rakazo/core/web-projects";

/** The workflow web_project returns for its guide action. */
export const WEB_PROJECT_GUIDE = `# Building a web app

Work in a loop: plan, change, look, check, and repeat until the checks pass.

1. Plan. Restate what the app must do and which pages and components it needs. Keep a short task list and update it as you go.
2. Start. web_project scaffold creates a React app with utility CSS classes and a component preview. Pick its template: ui for apps (the default), landing for marketing pages, dashboard for data views, starter only when the user wants no component libraries. For an existing app, work in its folder.
3. Change. Prefer web_project edit (find and replace across files, applied as one change and saved as a checkpoint). write_file is fine for new files. Add a *.stories.tsx file beside each reusable component, exporting one example per state (\`export default { title, component }\`, \`export const Primary = { args: {...} }\`).
4. Look. web_project preview starts the dev server and returns its URL. Open it with the page browser and look at what you built; the server reloads on every edit.
5. Check. web_project_verify runs the checks from inside the computer. Read every failure, fix the cause in code, and verify again. Stop only when the verdict is passed, or when next is stop: then tell the user what still fails and why.
6. Undo. If a change made things worse, web_project history and restore roll back to a checkpoint; restoring is itself a checkpoint, so it can be undone too.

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

Never call the work done because the code was written. It is done when verification passes.`;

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
