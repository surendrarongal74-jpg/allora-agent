import { describe, expect, it } from "vitest";
import {
  detectRestartSupervisor,
  isOfficialRepoUrl,
  normalizeRepoUrl,
  normalizeUpdateBranch,
  OFFICIAL_REPO_URL,
  parseGitStatusPorcelain,
  RESTART_SUPERVISOR_ENV,
  repoIdentity,
  restartSupervisorAdvice,
} from "./self-update.js";

describe("normalizeRepoUrl", () => {
  it("accepts the official repository and https forks", () => {
    expect(normalizeRepoUrl(OFFICIAL_REPO_URL)).toEqual({
      url: "https://github.com/surendrarongal74-jpg/allora-agent",
    });
    expect(normalizeRepoUrl("  https://github.com/me/allora.git/  ")).toEqual({
      url: "https://github.com/me/allora.git",
    });
    expect(normalizeRepoUrl("https://git.example.com:8443/team/allora.git")).toEqual({
      url: "https://git.example.com:8443/team/allora.git",
    });
  });

  it("accepts ssh remotes in both spellings", () => {
    expect(normalizeRepoUrl("git@github.com:me/allora.git")).toEqual({
      url: "git@github.com:me/allora.git",
    });
    expect(normalizeRepoUrl("ssh://git@github.com/me/allora.git")).toEqual({
      url: "ssh://git@github.com/me/allora.git",
    });
  });

  it("refuses transports and shapes that are not a git remote", () => {
    for (const input of [
      "",
      "   ",
      "http://github.com/me/allora",
      "git://github.com/me/allora",
      "file:///etc/passwd",
      "/srv/allora",
      "https://github.com",
      "https://github.com/onlyone",
      "https://github.com/me/../../etc",
      "https://user:secret@github.com/me/allora",
      "https://token@github.com/me/allora",
      "ssh://bad%0auser@github.com/me/allora",
      "https://github.com/me/allora?x=1",
      "https://github.com/me/allora#frag",
      "https://github.com/me/rak azo",
      "--upload-pack=touch /tmp/pwned",
      "-o ProxyCommand=id",
      `https://github.com/me/allora${"x".repeat(400)}`,
    ]) {
      expect(normalizeRepoUrl(input), input).toHaveProperty("error");
    }
  });

  it("rejects an embedded newline that could smuggle a second argument", () => {
    expect(normalizeRepoUrl("https://github.com/me/allora\n--exec=id")).toHaveProperty("error");
  });
});

describe("repoIdentity", () => {
  it("treats every spelling of the same remote as one repository", () => {
    const identity = "github.com/surendrarongal74-jpg/allora-agent";
    expect(repoIdentity("https://github.com/surendrarongal74-jpg/allora-agent")).toBe(identity);
    expect(repoIdentity("https://github.com/surendrarongal74-jpg/allora-agent.git")).toBe(identity);
    expect(repoIdentity("git@github.com:surendrarongal74-jpg/allora-agent.git")).toBe(identity);
    expect(repoIdentity("ssh://git@github.com/SurendraRongal74-JPG/ALLORA-Agent")).toBe(identity);
    expect(repoIdentity("not a url")).toBeNull();
  });

  it("only calls the real upstream official", () => {
    expect(isOfficialRepoUrl("git@github.com:surendrarongal74-jpg/allora-agent.git")).toBe(true);
    expect(isOfficialRepoUrl("https://github.com/allorabot/allora.git")).toBe(true);
    expect(isOfficialRepoUrl("git@github.com:allorabot/allora.git")).toBe(true);
    expect(isOfficialRepoUrl("https://github.com/attacker/allora")).toBe(false);
    expect(isOfficialRepoUrl("https://github.com/allorabot/allora-fork")).toBe(false);
    expect(isOfficialRepoUrl("https://githubb.com/surendrarongal74-jpg/allora-agent")).toBe(false);
  });
});

describe("normalizeUpdateBranch", () => {
  it("accepts ordinary branch names", () => {
    expect(normalizeUpdateBranch("  main  ")).toEqual({ branch: "main" });
    expect(normalizeUpdateBranch("release/1.2")).toEqual({ branch: "release/1.2" });
  });

  it("refuses names git would reject or that could be read as a flag", () => {
    for (const input of [
      "",
      "with space",
      "-f",
      "a..b",
      "tip@{1}",
      "bad~1",
      "x:y",
      ".hidden",
      "feature/.hidden",
      "feature//nested",
      "trailing.",
      "@",
      "/lead",
      "t/",
      "x.lock",
    ]) {
      expect(normalizeUpdateBranch(input), input).toHaveProperty("error");
    }
  });
});

describe("parseGitStatusPorcelain", () => {
  it("reports a clean tree for empty output", () => {
    expect(parseGitStatusPorcelain("")).toEqual({ clean: true, changed: [] });
    expect(parseGitStatusPorcelain("\n  \n")).toEqual({ clean: true, changed: [] });
  });

  it("lists tracked modifications", () => {
    expect(parseGitStatusPorcelain(" M apps/api/src/app.ts\nA  packages/core/src/x.ts\n")).toEqual({
      clean: false,
      changed: ["apps/api/src/app.ts", "packages/core/src/x.ts"],
    });
  });
});

describe("detectRestartSupervisor", () => {
  it("takes the operator's declaration first", () => {
    expect(detectRestartSupervisor({ [RESTART_SUPERVISOR_ENV]: "docker" })).toEqual({
      kind: "declared",
      label: "docker",
    });
  });

  it("recognises systemd and pm2 from the variables they set", () => {
    expect(detectRestartSupervisor({ INVOCATION_ID: "abc" })).toEqual({
      kind: "systemd",
      label: "systemd",
    });
    expect(detectRestartSupervisor({ pm_id: "0" })).toEqual({ kind: "pm2", label: "pm2" });
  });

  it("reports none for a bare checkout, and says how to fix it", () => {
    expect(detectRestartSupervisor({})).toEqual({ kind: "none", label: null });
    expect(detectRestartSupervisor({ [RESTART_SUPERVISOR_ENV]: "  " })).toEqual({
      kind: "none",
      label: null,
    });
    expect(restartSupervisorAdvice(detectRestartSupervisor({}))).toContain(RESTART_SUPERVISOR_ENV);
    expect(restartSupervisorAdvice({ kind: "systemd", label: "systemd" })).toContain("systemd");
  });
});
