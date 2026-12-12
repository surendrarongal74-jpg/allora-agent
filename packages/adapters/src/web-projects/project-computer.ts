import type { AdapterContext, ComputerRef, SandboxProvider } from "@rakazo/adapter-kit";
import { deadlineSignal } from "@rakazo/core";

export type ScriptResult = { code: number; stdout: string; stderr: string };

/** The bot's computer as web project work sees it: a POSIX shell and its files. */
export interface ProjectComputer {
  /** Run a bash script; `args` are its positional parameters ($1, $2, ...), never interpolated. */
  run(script: string, args: readonly string[], timeoutMs: number): Promise<ScriptResult>;
  readFile(path: string, maxBytes: number): Promise<Uint8Array>;
  writeFile(path: string, content: Uint8Array): Promise<void>;
}

const OUTPUT_KEPT_CHARS = 400_000;

/**
 * A project computer over a sandbox. Paths are already resolved to the bot's workspace, and
 * scripts run from the workspace root so they read relative paths the way file reads do.
 */
export function sandboxProjectComputer(
  sandbox: SandboxProvider,
  computer: ComputerRef,
  context: AdapterContext,
): ProjectComputer {
  return {
    async run(script, args, timeoutMs) {
      let stdout = "";
      let stderr = "";
      let code = -1;
      for await (const event of sandbox.execute(
        computer,
        { argv: ["bash", "-c", script, "allora", ...args], cwd: ".", timeoutMs },
        {
          ...context,
          signal: deadlineSignal(timeoutMs + 5_000, context.signal),
        },
      )) {
        if (event.type === "stdout") stdout = (stdout + event.data).slice(-OUTPUT_KEPT_CHARS);
        else if (event.type === "stderr") stderr = (stderr + event.data).slice(-OUTPUT_KEPT_CHARS);
        else code = event.code;
      }
      return { code, stdout, stderr };
    },
    readFile: (path, maxBytes) => sandbox.readFile(computer, path, context, { maxBytes }),
    writeFile: (path, content) => sandbox.writeFile(computer, { path, content }, context),
  };
}

/** Last lines of a command's output, for an error the model can act on. */
export function outputTail(result: ScriptResult, chars = 2_000): string {
  return `${result.stdout}\n${result.stderr}`.trim().slice(-chars);
}
