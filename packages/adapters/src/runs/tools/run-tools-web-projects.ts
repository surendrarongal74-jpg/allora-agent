import { applyTextEdits, redactSecrets } from "@rakazo/core";
import type { VerificationCheckKind } from "@rakazo/core/web-projects";
import {
  isWebProjectName,
  isWebProjectTemplate,
  searchComponentCatalog,
  searchInteractionPatterns,
  VERIFICATION_CHECK_KINDS,
  verificationThresholdsSchema,
} from "@rakazo/core/web-projects";
import { getLogger } from "@rakazo/logging";
import { sandboxKindCapabilities } from "../../computers/sandbox/sandbox-kind-capabilities.js";
import { resolveBotWorkspacePath } from "../../computers/screens/computer-support.js";
import type { WEB_PROJECT_ACTIONS } from "../../tools/builtin-web-project.tool-definition.js";
import {
  INTERACTION_ACTIONS,
  VISUAL_EDIT_ACTIONS,
  WEB_PROJECT_EDITS_MAX,
  WEB_PROJECT_TOOL,
  WEB_PROJECT_VERIFY_TOOL,
  WEB_PROJECT_VISUAL_EDIT_TOOL,
} from "../../tools/builtin-web-project.tool-definition.js";
import type { ComponentDiscoveryProvider } from "../../web-projects/component-discovery.js";
import {
  componentDiscoveryConfigFromEnv,
  configuredComponentDiscovery,
} from "../../web-projects/component-discovery.js";
import { rgbaImageCodec } from "../../web-projects/image-codec.js";
import {
  diffCheckpoint,
  listCheckpoints,
  restoreCheckpoint,
  saveCheckpoint,
} from "../../web-projects/project-checkpoints.js";
import type { ProjectComputer } from "../../web-projects/project-computer.js";
import { sandboxProjectComputer } from "../../web-projects/project-computer.js";
import type { Interaction } from "../../web-projects/project-verify.js";
import { verificationToolResult, verifyWebProject } from "../../web-projects/project-verify.js";
import {
  editWebProjectElement,
  findWebProjectElements,
  instrumentWebProject,
  scaffoldWebProject,
  startWebProjectPreview,
  stripWebProjectIds,
  WebProjectError,
} from "../../web-projects/project-workflow.js";
import { siteCheckEngines } from "../../web-projects/site-check-engines.js";
import { verificationNextStep, WEB_PROJECT_GUIDE } from "../../web-projects/web-projects.prompt.js";
import type { RunContext } from "../assembly/run-context.js";
import type { ToolCall, ToolHandlers } from "./run-tool-gate.js";

const DEFAULT_CHECKS: VerificationCheckKind[] = [
  "smoke",
  "audit",
  "accessibility",
  "components",
  "design",
];
const SOURCE_MAX_BYTES = 2_000_000;

class InputError extends Error {}

function text(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) throw new InputError(`${field} is required.`);
  return value.trim();
}

function optionalText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

/** A path inside the project: relative, and never climbing out of it. */
function projectRelative(value: unknown, field: string): string {
  const path = text(value, field).replace(/^\.\//, "");
  if (path.startsWith("/") || path.split("/").includes("..")) {
    throw new InputError(`${field} must be a path inside the project.`);
  }
  return path;
}

async function projectComputer(ctx: RunContext, call: ToolCall): Promise<ProjectComputer> {
  const computer = await ctx.computer.get("tool", call.name);
  if (ctx.computer.hostEnvironment || sandboxKindCapabilities(computer.kind).nativeShell) {
    throw new InputError("Web projects are built in this bot's own Linux computer, not this one.");
  }
  ctx.computer.checkpoint.markDirty();
  return sandboxProjectComputer(ctx.deps.sandbox, computer, ctx.context);
}

function projectDir(ctx: RunContext, value: unknown): string {
  return resolveBotWorkspacePath(ctx.computer.mode, ctx.bot.id, text(value, "project")).replace(
    /\/+$/,
    "",
  );
}

/** Model mistakes and project failures go back to the model; anything else is ours to log. */
async function answer(ctx: RunContext, call: ToolCall, work: () => Promise<unknown>) {
  try {
    const result = await work();
    // Diffs and file text can hold a value this run must not show.
    return call.finish(
      ctx.secrets.length ? JSON.parse(redactSecrets(JSON.stringify(result), ctx.secrets)) : result,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!(error instanceof InputError || error instanceof WebProjectError)) {
      getLogger().warn(`${call.name} failed`, { reason: redactSecrets(message, ctx.secrets) });
    }
    return call.finish({ error: redactSecrets(message, ctx.secrets) });
  }
}

let discovery: Promise<ComponentDiscoveryProvider | undefined> | undefined;

/** The built-in catalog's matches, and a configured component index's when there is one. */
async function findComponents(query: string, signal: AbortSignal) {
  const patterns = searchInteractionPatterns(query);
  const catalog = {
    libraries: searchComponentCatalog(query),
    ...(patterns.length ? { patterns } : {}),
  };
  discovery ??= configuredComponentDiscovery(componentDiscoveryConfigFromEnv(process.env));
  const provider = await discovery;
  if (!provider) return { catalog };
  try {
    return { catalog, more: await provider.search(query, { limit: 5, signal }) };
  } catch (error) {
    // The catalog still answers; the model learns the index did not.
    getLogger().warn("component discovery failed", { error });
    return { catalog, more: { error: "The component index did not answer." } };
  }
}

/** Find-and-replace edits across files: every file is checked before any is written. */
async function editFiles(computer: ProjectComputer, dir: string, args: Record<string, unknown>) {
  const raw = Array.isArray(args.edits) ? args.edits : [];
  if (raw.length === 0) throw new InputError("edits must be a non-empty list.");
  if (raw.length > WEB_PROJECT_EDITS_MAX) {
    throw new InputError(`Send at most ${WEB_PROJECT_EDITS_MAX} edits at once.`);
  }
  const byFile = new Map<string, { find: string; replace: string }[]>();
  for (const [index, item] of raw.entries()) {
    const edit = item as { path?: unknown; find?: unknown; replace?: unknown } | null;
    if (typeof edit?.find !== "string" || typeof edit.replace !== "string") {
      throw new InputError(`Edit ${index + 1}: needs path, find and replace.`);
    }
    const path = projectRelative(edit.path, `Edit ${index + 1} path`);
    byFile.set(path, [...(byFile.get(path) ?? []), { find: edit.find, replace: edit.replace }]);
  }
  const updates: [string, string][] = [];
  for (const [path, edits] of byFile) {
    const source = new TextDecoder().decode(
      await computer.readFile(`${dir}/${path}`, SOURCE_MAX_BYTES).catch(() => {
        throw new InputError(`${path} could not be read.`);
      }),
    );
    const result = applyTextEdits(source, edits, path);
    if (!result.ok) throw new InputError(`${path}: ${result.error}`);
    updates.push([path, result.source]);
  }
  await saveCheckpoint(computer, dir, "Before edit");
  for (const [path, source] of updates) {
    await computer.writeFile(`${dir}/${path}`, new TextEncoder().encode(source));
  }
  const message = optionalText(args.message) ?? `Edit ${[...byFile.keys()].join(", ")}`;
  return {
    ok: true,
    files: [...byFile.keys()],
    checkpoint: await saveCheckpoint(computer, dir, message),
  };
}

async function webProject(ctx: RunContext, call: ToolCall) {
  const { args } = call;
  const action = args.action as (typeof WEB_PROJECT_ACTIONS)[number];
  if (action === "guide") return { guide: WEB_PROJECT_GUIDE };
  if (action === "components") return findComponents(text(args.query, "query"), ctx.context.signal);
  const dir = projectDir(ctx, args.project);
  const computer = await projectComputer(ctx, call);
  switch (action) {
    case "scaffold": {
      const name = text(args.name, "name");
      if (!isWebProjectName(name))
        throw new InputError("name is lowercase letters, digits and hyphens.");
      const template = args.template ?? "ui";
      if (!isWebProjectTemplate(template))
        throw new InputError("template is not one of the listed templates.");
      return {
        ok: true,
        template,
        ...(await scaffoldWebProject(
          computer,
          dir,
          name,
          optionalText(args.title) ?? name,
          template,
        )),
        next: "Call preview to install and start it.",
      };
    }
    case "preview": {
      const port = typeof args.port === "number" ? args.port : undefined;
      return {
        ok: true,
        ...(await startWebProjectPreview(computer, dir, port, ctx.context.signal)),
      };
    }
    case "edit":
      return editFiles(computer, dir, args);
    case "checkpoint":
      return {
        ok: true,
        checkpoint: await saveCheckpoint(computer, dir, optionalText(args.message) ?? "Checkpoint"),
      };
    case "history":
      return { checkpoints: await listCheckpoints(computer, dir) };
    case "diff":
      return { diff: await diffCheckpoint(computer, dir, text(args.checkpoint, "checkpoint")) };
    case "restore":
      return {
        ok: true,
        checkpoint: await restoreCheckpoint(computer, dir, text(args.checkpoint, "checkpoint")),
      };
    default:
      throw new InputError(
        `action must be one of guide, components, scaffold, preview, edit, checkpoint, history, diff, restore.`,
      );
  }
}

async function visualEdit(ctx: RunContext, call: ToolCall) {
  const { args } = call;
  const action = args.action as (typeof VISUAL_EDIT_ACTIONS)[number];
  if (!VISUAL_EDIT_ACTIONS.includes(action)) {
    throw new InputError(`action must be one of ${VISUAL_EDIT_ACTIONS.join(", ")}.`);
  }
  const dir = projectDir(ctx, args.project);
  const computer = await projectComputer(ctx, call);
  switch (action) {
    case "add_ids":
      return { ok: true, ...(await instrumentWebProject(computer, dir)) };
    case "remove_ids":
      return { ok: true, ...(await stripWebProjectIds(computer, dir)) };
    case "find": {
      const elements = await findWebProjectElements(computer, dir, text(args.query, "query"));
      return elements.length
        ? { elements }
        : {
            elements,
            hint: "Nothing matched. Try other words from its text or classes, or call add_ids first.",
          };
    }
    case "edit": {
      const attributes =
        args.attributes && typeof args.attributes === "object"
          ? Object.fromEntries(
              Object.entries(args.attributes as Record<string, unknown>).map(([name, value]) => [
                name,
                value === null ? null : String(value),
              ]),
            )
          : undefined;
      const edit = {
        ...(typeof args.text === "string" ? { text: args.text } : {}),
        addClasses: stringList(args.add_classes),
        removeClasses: stringList(args.remove_classes),
        ...(attributes ? { attributes } : {}),
      };
      if (
        edit.text === undefined &&
        !edit.addClasses.length &&
        !edit.removeClasses.length &&
        !attributes
      ) {
        throw new InputError("Give text, add_classes, remove_classes or attributes to change.");
      }
      return {
        ok: true,
        ...(await editWebProjectElement(computer, dir, text(args.id, "id"), edit)),
      };
    }
  }
}

function interactions(value: unknown): Interaction[] {
  if (!Array.isArray(value)) return [];
  return value.map((item, index) => {
    const step = (item ?? {}) as Record<string, unknown>;
    const action = step.action as Interaction["action"];
    if (!INTERACTION_ACTIONS.includes(action)) {
      throw new InputError(
        `Interaction ${index + 1}: action must be one of ${INTERACTION_ACTIONS.join(", ")}.`,
      );
    }
    const field = (name: string) =>
      typeof step[name] === "string" ? { [name]: step[name] as string } : {};
    return {
      action,
      ...field("selector"),
      ...field("value"),
      ...field("text"),
      ...field("key"),
      ...field("url"),
    };
  });
}

async function verify(ctx: RunContext, call: ToolCall) {
  const { args } = call;
  const url = text(args.url, "url");
  if (!/^https?:\/\//.test(url)) throw new InputError("url must start with http:// or https://.");
  const requested = stringList(args.checks);
  const unknown = requested.filter(
    (kind) => !VERIFICATION_CHECK_KINDS.includes(kind as VerificationCheckKind),
  );
  if (unknown.length) throw new InputError(`Unknown checks: ${unknown.join(", ")}.`);
  const thresholds =
    args.thresholds === undefined
      ? undefined
      : verificationThresholdsSchema.safeParse(args.thresholds);
  if (thresholds && !thresholds.success)
    throw new InputError("thresholds do not match the schema.");
  const reference = optionalText(args.reference);
  const checks = requested.length
    ? (requested as VerificationCheckKind[])
    : reference
      ? [...DEFAULT_CHECKS, "visual" as const]
      : DEFAULT_CHECKS;
  const dir = projectDir(ctx, args.project);
  const computer = await projectComputer(ctx, call);
  const outcome = await verifyWebProject(
    computer,
    siteCheckEngines,
    rgbaImageCodec,
    {
      dir,
      url,
      checks,
      thresholds: thresholds?.data,
      interactions: interactions(args.interactions),
      previewUrl: optionalText(args.preview_url),
      reference: reference === undefined ? undefined : projectRelative(reference, "reference"),
      maxAttempts: typeof args.max_attempts === "number" ? args.max_attempts : undefined,
    },
    new Date(),
  );
  const result = verificationToolResult(outcome, thresholds?.data);
  return { ...result, instruction: verificationNextStep(result.next) };
}

export const webProjectHandlers: ToolHandlers = {
  [WEB_PROJECT_TOOL]: (ctx, call) => answer(ctx, call, () => webProject(ctx, call)),
  [WEB_PROJECT_VISUAL_EDIT_TOOL]: (ctx, call) => answer(ctx, call, () => visualEdit(ctx, call)),
  [WEB_PROJECT_VERIFY_TOOL]: (ctx, call) => answer(ctx, call, () => verify(ctx, call)),
};
