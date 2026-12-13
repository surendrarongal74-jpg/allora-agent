import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createWriteStream, existsSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";

/** Runs a command and collects its output. Rejects with the output when it exits non-zero. */
export function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    const add = (chunk) => {
      out += chunk.toString();
      if (out.length > 200_000) out = out.slice(-200_000);
    };
    child.stdout.on("data", add);
    child.stderr.on("data", add);
    const timer = options.timeoutMs
      ? setTimeout(() => child.kill("SIGTERM"), options.timeoutMs)
      : undefined;
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(new Error(`${command}: ${error.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error(`${command} ${args.join(" ")} exited ${code}\n${tail(out, 4000)}`));
    });
  });
}

export function sh(script, options = {}) {
  return run("bash", ["-lc", script], options);
}

export function tail(text, size = 3000) {
  return text.length > size ? `…${text.slice(-size)}` : text;
}

export function freePort(from = 4100) {
  return new Promise((resolve) => {
    const probe = (port) => {
      const server = createServer();
      server.once("error", () => probe(port + 1));
      server.once("listening", () => server.close(() => resolve(port)));
      server.listen(port, "0.0.0.0");
    };
    probe(from);
  });
}

/** Long work (APK builds, deploys) runs as a job the agent checks with job_status. */
const jobs = new Map();

export function startJob(user, label, script, options = {}) {
  const id = `job_${randomBytes(6).toString("hex")}`;
  const log = join(user.dir, `${id}.log`);
  const stream = createWriteStream(log);
  const child = spawn("bash", ["-lc", script], {
    cwd: options.cwd,
    env: { ...process.env, ...options.env },
    stdio: ["ignore", "pipe", "pipe"],
    detached: false,
  });
  child.stdout.pipe(stream);
  child.stderr.pipe(stream);
  const job = { id, user: user.id, label, status: "running", startedAt: new Date().toISOString(), log, result: null };
  jobs.set(id, job);
  child.on("close", async (code) => {
    job.finishedAt = new Date().toISOString();
    if (code === 0) {
      try {
        job.result = options.onSuccess ? await options.onSuccess() : null;
        job.status = "succeeded";
      } catch (error) {
        job.status = "failed";
        job.error = String(error?.message || error);
      }
    } else {
      job.status = "failed";
      job.error = `exited ${code}`;
    }
  });
  return job;
}

export function jobStatus(user, id) {
  const job = jobs.get(id);
  if (!job || job.user !== user.id) return null;
  const log = existsSync(job.log) ? readFileSync(job.log, "utf8") : "";
  const { log: _path, user: _user, ...rest } = job;
  return { ...rest, logTail: tail(log, 2500) };
}
