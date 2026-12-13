// Per-user storage. A user is the bearer token their MCP connection sends: its hash names the
// folder, and the token itself (with the server secret) seals what is stored there, so one user's
// tokens are unreadable with another user's connection.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const DATA_DIR = process.env.DEVTOOLS_DATA_DIR || join(process.env.HOME || "/tmp", ".allora-devtools");
const SERVER_SECRET = process.env.DEVTOOLS_SECRET || "";

export function userFromToken(token) {
  const id = createHash("sha256").update(`user:${token}`).digest("hex").slice(0, 32);
  const key = createHash("sha256").update(`seal:${SERVER_SECRET}:${token}`).digest();
  const dir = join(DATA_DIR, "users", id);
  mkdirSync(join(dir, "work"), { recursive: true });
  return { id, key, dir, work: join(dir, "work") };
}

export function seal(key, value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function open(key, sealed) {
  const raw = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8"));
}

function writeAtomic(path, text) {
  writeFileSync(`${path}.tmp`, text, { mode: 0o600 });
  renameSync(`${path}.tmp`, path);
}

/** Secrets (GitHub token, deploy tokens, social accounts), sealed per user. */
export function readSecrets(user) {
  try {
    return open(user.key, readFileSync(join(user.dir, "secrets.sealed"), "utf8"));
  } catch {
    return {};
  }
}

export function writeSecrets(user, secrets) {
  writeAtomic(join(user.dir, "secrets.sealed"), seal(user.key, secrets));
}

export function updateSecrets(user, change) {
  const next = change(readSecrets(user));
  writeSecrets(user, next);
  return next;
}

/** Plain JSON state that holds no secret (scheduled posts, jobs). */
export function readState(user, name, fallback) {
  try {
    return JSON.parse(readFileSync(join(user.dir, `${name}.json`), "utf8"));
  } catch {
    return fallback;
  }
}

export function writeState(user, name, value) {
  writeAtomic(join(user.dir, `${name}.json`), JSON.stringify(value, null, 2));
}

/** Server-wide sealed state (the post schedule), keyed by the server secret alone. */
const serverKey = createHash("sha256").update(`server:${SERVER_SECRET}`).digest();

export function readServerState(name, fallback) {
  try {
    return open(serverKey, readFileSync(join(DATA_DIR, `${name}.sealed`), "utf8"));
  } catch {
    return fallback;
  }
}

export function writeServerState(name, value) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeAtomic(join(DATA_DIR, `${name}.sealed`), seal(serverKey, value));
}
