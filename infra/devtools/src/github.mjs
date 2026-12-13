import { existsSync } from "node:fs";
import { basename } from "node:path";
import { run } from "./proc.mjs";
import { projectPath, slug } from "./projects.mjs";
import { readSecrets, updateSecrets } from "./store.mjs";

async function githubApi(token, path, init = {}) {
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`GitHub ${response.status}: ${body.message || "request failed"}`);
  return body;
}

function githubAuth(user) {
  const github = readSecrets(user).github;
  if (!github?.token)
    throw new Error(
      "No GitHub token saved. Ask the user for a fine-grained personal access token with Contents read/write (and Administration to create repos), then call set_github_token.",
    );
  return github;
}

/** git with the token sent as a header for this one command, so it is never written to .git/config. */
function git(github, args, cwd) {
  const basic = Buffer.from(`x-access-token:${github.token}`).toString("base64");
  return run("git", ["-c", `http.https://github.com/.extraheader=AUTHORIZATION: basic ${basic}`, ...args], {
    cwd,
    env: { GIT_TERMINAL_PROMPT: "0" },
    timeoutMs: 600_000,
  });
}

function repoUrl(repo) {
  const name = repo.replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "");
  if (!/^[\w.-]+\/[\w.-]+$/.test(name)) throw new Error("repo must be owner/name or a github.com URL.");
  return { name, url: `https://github.com/${name}.git` };
}

export const githubTools = [
  {
    name: "set_github_token",
    description:
      "Save the user's GitHub personal access token (sealed, per user) for github_clone and github_push. Only call with a token the user gave you for this.",
    inputSchema: { type: "object", properties: { token: { type: "string", minLength: 20 } }, required: ["token"] },
    async handler(user, { token }) {
      const me = await githubApi(token, "/user");
      updateSecrets(user, (secrets) => ({ ...secrets, github: { token, login: me.login, id: me.id } }));
      return { saved: true, login: me.login };
    },
  },
  {
    name: "github_clone",
    description: "Clone a GitHub repository (owner/name or URL) into the workspace; private repos use the saved token.",
    inputSchema: {
      type: "object",
      properties: {
        repo: { type: "string" },
        branch: { type: "string" },
        folder: { type: "string", description: "Workspace folder; defaults to the repo name." },
      },
      required: ["repo"],
    },
    async handler(user, { repo, branch, folder }) {
      const { name, url } = repoUrl(repo);
      const target = folder || basename(name);
      const dir = projectPath(user, target);
      if (existsSync(dir)) throw new Error(`${target} already exists in the workspace.`);
      const github = readSecrets(user).github ?? { token: "" };
      const args = ["clone", "--depth", "50", ...(branch ? ["--branch", branch] : []), url, dir];
      if (github.token) await git(github, args, user.work);
      else await run("git", args, { cwd: user.work, timeoutMs: 600_000 });
      return { folder: target, repo: name, branch: branch || "default" };
    },
  },
  {
    name: "github_push",
    description:
      "Commit everything in a workspace folder and push it to GitHub with the saved token. If the folder has no GitHub remote, pass repo (owner/name or just name) and it is created first (private unless public is true).",
    inputSchema: {
      type: "object",
      properties: {
        folder: { type: "string" },
        message: { type: "string" },
        branch: { type: "string" },
        repo: { type: "string" },
        public: { type: "boolean" },
      },
      required: ["folder", "message"],
    },
    async handler(user, { folder, message, branch, repo, public: isPublic }) {
      const github = githubAuth(user);
      const dir = projectPath(user, folder);
      if (!existsSync(`${dir}/.git`)) await run("git", ["init", "-b", branch || "main"], { cwd: dir });
      let remote = await run("git", ["remote", "get-url", "origin"], { cwd: dir }).catch(() => "");
      if (!remote.trim()) {
        const wanted = repo || slug(folder);
        const owner = wanted.includes("/") ? wanted.split("/")[0] : github.login;
        const name = wanted.includes("/") ? wanted.split("/")[1] : wanted;
        const exists = await githubApi(github.token, `/repos/${owner}/${name}`).catch(() => null);
        if (!exists) {
          const path = owner === github.login ? "/user/repos" : `/orgs/${owner}/repos`;
          await githubApi(github.token, path, {
            method: "POST",
            body: JSON.stringify({ name, private: !isPublic, auto_init: false }),
          });
        }
        remote = `https://github.com/${owner}/${name}.git`;
        await run("git", ["remote", "add", "origin", remote], { cwd: dir });
      }
      const email = `${github.id}+${github.login}@users.noreply.github.com`;
      await run("git", ["add", "-A"], { cwd: dir });
      const committed = await run(
        "git",
        ["-c", `user.name=${github.login}`, "-c", `user.email=${email}`, "commit", "-m", message],
        { cwd: dir },
      ).then(
        () => true,
        () => false,
      );
      const current = (await run("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: dir })).trim();
      const target = branch || current;
      await git(github, ["push", "-u", "origin", `HEAD:${target}`], dir);
      const sha = (await run("git", ["rev-parse", "HEAD"], { cwd: dir })).trim();
      return { pushed: true, committed, branch: target, sha, remote: remote.trim().replace(/\.git$/, "") };
    },
  },
];
