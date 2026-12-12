import type { ConnectorTool } from "@rakazo/adapter-kit";
import {
  ISSUE_IMPACTS,
  VERIFICATION_CHECK_KINDS,
  WEB_PROJECT_TEMPLATES,
} from "@rakazo/core/web-projects";

export const WEB_PROJECT_TOOL = "web_project";
export const WEB_PROJECT_VISUAL_EDIT_TOOL = "web_project_visual_edit";
export const WEB_PROJECT_VERIFY_TOOL = "web_project_verify";
export const WEB_PROJECT_TOOL_NAMES = [
  WEB_PROJECT_TOOL,
  WEB_PROJECT_VISUAL_EDIT_TOOL,
  WEB_PROJECT_VERIFY_TOOL,
] as const;

export const WEB_PROJECT_ACTIONS = [
  "guide",
  "components",
  "scaffold",
  "preview",
  "edit",
  "checkpoint",
  "history",
  "diff",
  "restore",
] as const;
export const VISUAL_EDIT_ACTIONS = ["add_ids", "find", "edit", "remove_ids"] as const;
export const INTERACTION_ACTIONS = [
  "click",
  "fill",
  "press",
  "goto",
  "expect_visible",
  "expect_text",
] as const;
export const WEB_PROJECT_EDITS_MAX = 50;

const project = {
  type: "string",
  minLength: 1,
  maxLength: 500,
  description: "The project's folder in this bot's workspace, such as sites/landing.",
};

const score = { type: "number", minimum: 0, maximum: 100 };

/** Build, preview, version and check web apps in this bot's computer. */
export const webProjectTools: ConnectorTool[] = [
  {
    name: WEB_PROJECT_TOOL,
    description:
      'Build a web app in this bot\'s computer. Call {"action":"guide"} first for the workflow. components suggests which component library and items fit a need, with the command that adds them; scaffold creates an app from a template; preview installs dependencies and starts its dev server, returning a URL to open with the page browser; edit applies find-and-replace edits across files as one change; checkpoint, history, diff and restore save, list, compare and roll back versions. Every edit and restore is saved as a checkpoint, so any change can be undone.',
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: [...WEB_PROJECT_ACTIONS] },
        project,
        name: {
          type: "string",
          pattern: "^[a-z0-9][a-z0-9-]{0,63}$",
          description: "scaffold: package name.",
        },
        title: { type: "string", maxLength: 200, description: "scaffold: the page title." },
        template: {
          type: "string",
          enum: [...WEB_PROJECT_TEMPLATES],
          description:
            "scaffold: starter is plain utility classes; ui adds accessible components and icons; landing adds animated sections; dashboard adds KPI cards and charts. Default ui.",
        },
        query: {
          type: "string",
          minLength: 1,
          maxLength: 300,
          description: "components: what the interface needs, such as a pricing table.",
        },
        port: { type: "integer", minimum: 1024, maximum: 65535, description: "preview: port." },
        edits: {
          type: "array",
          maxItems: WEB_PROJECT_EDITS_MAX,
          description:
            "edit: each find must occur exactly once in its file. All edits apply or none do.",
          items: {
            type: "object",
            properties: {
              path: { type: "string", minLength: 1, description: "File, relative to the project." },
              find: { type: "string", minLength: 1 },
              replace: { type: "string" },
            },
            required: ["path", "find", "replace"],
          },
        },
        message: { type: "string", maxLength: 200, description: "edit, checkpoint: what changed." },
        checkpoint: { type: "string", description: "diff, restore: an id from history." },
      },
      required: ["action"],
    },
  },
  {
    name: WEB_PROJECT_VISUAL_EDIT_TOOL,
    description:
      "Edit a web app's elements by what they look like instead of by file. add_ids tags each element in the code with a source id; find lists elements whose text, classes or tag match a query, with id, file and line; edit changes one element's classes, attributes or text in its source; remove_ids strips the ids before shipping. Each edit is saved as a checkpoint.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: [...VISUAL_EDIT_ACTIONS] },
        project,
        query: {
          type: "string",
          minLength: 1,
          maxLength: 200,
          description: "find: words to match.",
        },
        id: { type: "string", maxLength: 100, description: "edit: the element's id from find." },
        add_classes: { type: "array", items: { type: "string", maxLength: 200 }, maxItems: 50 },
        remove_classes: { type: "array", items: { type: "string", maxLength: 200 }, maxItems: 50 },
        attributes: {
          type: "object",
          additionalProperties: { type: ["string", "null"] },
          description: "edit: attribute values to set; null removes one.",
        },
        text: { type: "string", maxLength: 5000, description: "edit: the element's new text." },
      },
      required: ["action", "project"],
    },
  },
  {
    name: WEB_PROJECT_VERIFY_TOOL,
    description:
      "Check a running web app the way a user and an auditor would, from inside this bot's computer: smoke loads it in a browser (errors, blank page, screenshot, scripted interactions); audit scores performance, accessibility, best practices and SEO; accessibility lists rule violations; components renders each *.stories.tsx example on its own; visual compares the render with a reference image; design flags what makes a page look generated (emoji as icons, fixed inline styles, the template's untouched theme, no chosen typeface, leftover placeholders). Returns a verdict, failures and next. A web app is not done until this passes: fix the failures and verify again while next is fix or complete_checks.",
    inputSchema: {
      type: "object",
      properties: {
        project,
        url: { type: "string", description: "The running app, such as the URL preview returned." },
        checks: {
          type: "array",
          items: { type: "string", enum: [...VERIFICATION_CHECK_KINDS] },
          description: "Default smoke, audit, accessibility, components and design.",
        },
        reference: {
          type: "string",
          description: "visual: an image file in the project the page should look like.",
        },
        interactions: {
          type: "array",
          maxItems: 30,
          description: "smoke: steps run in order after the page loads.",
          items: {
            type: "object",
            properties: {
              action: { type: "string", enum: [...INTERACTION_ACTIONS] },
              selector: { type: "string" },
              value: { type: "string" },
              text: { type: "string" },
              key: { type: "string" },
              url: { type: "string" },
            },
            required: ["action"],
          },
        },
        preview_url: {
          type: "string",
          description: "components: the preview page, if not /preview.html.",
        },
        thresholds: {
          type: "object",
          properties: {
            scores: {
              type: "object",
              properties: {
                performance: score,
                accessibility: score,
                bestPractices: score,
                seo: score,
              },
            },
            maxConsoleErrors: { type: "integer", minimum: 0 },
            failAtImpact: { type: "string", enum: [...ISSUE_IMPACTS] },
            minSimilarity: { type: "number", minimum: 0, maximum: 1 },
          },
        },
        max_attempts: { type: "integer", minimum: 1, maximum: 20 },
      },
      required: ["project", "url"],
    },
  },
];
