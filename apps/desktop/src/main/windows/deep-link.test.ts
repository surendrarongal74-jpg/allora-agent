import { flush } from "@allora/core/test-async";
import { getLogger } from "@allora/logging";
import type { BrowserWindow } from "electron";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  extractDeepLinkFromArgv,
  navigateWindowToDeepLink,
  parseDeepLink,
  resolveDeepLinkTarget,
} from "./deep-link.js";

describe("parseDeepLink", () => {
  it("parses valid allora://app/<botId> links with optional query and hash", () => {
    expect(parseDeepLink("allora://app/c000000000000000000000001")).toEqual({
      botId: "c000000000000000000000001",
      search: "",
      hash: "",
    });
    expect(parseDeepLink("allora://app/bot_1-Alpha?m=msg_42&routine=r1#bottom")).toEqual({
      botId: "bot_1-Alpha",
      search: "?m=msg_42&routine=r1",
      hash: "#bottom",
    });
    expect(parseDeepLink("ALLORA://APP/BotCase123")).toEqual({
      botId: "BotCase123",
      search: "",
      hash: "",
    });
  });

  it.each([
    ["empty string", ""],
    ["non-allora scheme", "https://example.com/app/bot-1"],
    ["javascript scheme", "javascript:alert(1)"],
    ["opaque allora without slashes", "allora:app/bot-1"],
    ["unknown host billing", "allora://billing"],
    ["unknown host sign-in", "allora://sign-in"],
    ["unknown host mcp-oauth", "allora://mcp-oauth?code=123"],
    ["arbitrary origin host", "allora://evil.example/app/bot-1"],
    ["missing bot id", "allora://app"],
    ["empty bot id", "allora://app/"],
    ["trailing slash", "allora://app/bot-1/"],
    ["extra path segments", "allora://app/bot-1/settings"],
    ["protocol-relative path", "allora://app//evil.example"],
    ["dot traversal", "allora://app/.."],
    ["nested dot traversal", "allora://app/bot-1/../billing"],
    ["encoded traversal", "allora://app/..%2Fbilling"],
    ["encoded slash", "allora://app/bot%2Fother"],
    ["backslash in path", "allora://app/bot\\other"],
    ["embedded credentials", "allora://user:pass@app/bot-1"],
    ["embedded user only", "allora://user@app/bot-1"],
    ["explicit port", "allora://app:8443/bot-1"],
    ["reserved route board", "allora://app/board"],
    ["reserved route artifacts", "allora://app/artifacts"],
    ["reserved route group prefix", "allora://app/g"],
    ["reserved route nav link prefix", "allora://app/x"],
    ["reserved route case-insensitive", "allora://app/BOARD"],
    ["control char newline", "allora://app/bot-1\n"],
    ["control char null", "allora://app/bot-1\u0000"],
    ["leading whitespace", " allora://app/bot-1"],
    ["embedded space", "allora://app/bot 1"],
    ["overlong bot id", `allora://app/${"a".repeat(201)}`],
  ])("rejects %s", (_label, input) => {
    expect(parseDeepLink(input)).toBeNull();
  });
});

describe("extractDeepLinkFromArgv", () => {
  it("picks the last valid deep link and ignores invalid allora links or flags", () => {
    expect(
      extractDeepLinkFromArgv([
        "/usr/bin/allora",
        "allora://app/bot-first",
        "allora://billing",
        "--flag=allora://app/ignored",
        "allora://app/bot-second",
      ]),
    ).toEqual({
      botId: "bot-second",
      search: "",
      hash: "",
    });
  });

  it("returns null when no valid deep link is present", () => {
    expect(
      extractDeepLinkFromArgv(["ALLORA.exe", "--headless", "allora://billing", "https://x.test"]),
    ).toBeNull();
  });
});

describe("resolveDeepLinkTarget", () => {
  it("resolves against the configured server origin and never lets the link pick an origin", () => {
    const link = parseDeepLink("allora://app/bot-123?m=msg-9#top");
    expect(link).not.toBeNull();
    expect(resolveDeepLinkTarget(link!, "https://allora.example:8443/some/old/path")).toBe(
      "https://allora.example:8443/app/bot-123?m=msg-9#top",
    );
    expect(resolveDeepLinkTarget(link!, "http://127.0.0.1:45173")).toBe(
      "http://127.0.0.1:45173/app/bot-123?m=msg-9#top",
    );
  });

  it("returns null when no valid http(s) target server is configured", () => {
    const link = parseDeepLink("allora://app/bot-123")!;
    expect(resolveDeepLinkTarget(link, null)).toBeNull();
    expect(resolveDeepLinkTarget(link, "")).toBeNull();
    expect(resolveDeepLinkTarget(link, "not-a-url")).toBeNull();
    expect(resolveDeepLinkTarget(link, "file:///tmp/index.html")).toBeNull();
    expect(resolveDeepLinkTarget(link, "data:text/html,hi")).toBeNull();
  });
});

describe("navigateWindowToDeepLink", () => {
  function fakeWindow(currentUrl = "https://allora.example/app/other") {
    const loadURL = vi.fn(() => Promise.resolve());
    return {
      isDestroyed: vi.fn(() => false),
      webContents: {
        getURL: vi.fn(() => currentUrl),
        isLoadingMainFrame: vi.fn(() => false),
        loadURL,
      },
    } as unknown as BrowserWindow & {
      webContents: {
        isLoadingMainFrame: ReturnType<typeof vi.fn>;
        loadURL: ReturnType<typeof vi.fn>;
      };
    };
  }

  it("loads the resolved in-app URL on the existing window", () => {
    const win = fakeWindow("https://allora.example/app/other");
    const link = parseDeepLink("allora://app/bot-42")!;
    expect(navigateWindowToDeepLink(win, link, "https://allora.example")).toBe(true);
    expect(win.webContents.loadURL).toHaveBeenCalledWith("https://allora.example/app/bot-42");
  });

  it("skips reloading when the window is already on the exact target URL", () => {
    const win = fakeWindow("https://allora.example/app/bot-42");
    const link = parseDeepLink("allora://app/bot-42")!;
    expect(navigateWindowToDeepLink(win, link, "https://allora.example")).toBe(true);
    expect(win.webContents.loadURL).not.toHaveBeenCalled();
  });

  it("loads the latest target when a navigation is already in progress", () => {
    const win = fakeWindow("https://allora.example/app/bot-42");
    win.webContents.isLoadingMainFrame.mockReturnValue(true);
    const link = parseDeepLink("allora://app/bot-42")!;
    expect(navigateWindowToDeepLink(win, link, "https://allora.example")).toBe(true);
    expect(win.webContents.loadURL).toHaveBeenCalledWith("https://allora.example/app/bot-42");
  });

  it("returns false when the window is destroyed or no target server is set", () => {
    const destroyed = fakeWindow();
    (destroyed.isDestroyed as ReturnType<typeof vi.fn>).mockReturnValue(true);
    const link = parseDeepLink("allora://app/bot-42")!;
    expect(navigateWindowToDeepLink(destroyed, link, "https://allora.example")).toBe(false);
    expect(destroyed.webContents.loadURL).not.toHaveBeenCalled();

    const alive = fakeWindow();
    expect(navigateWindowToDeepLink(alive, link, null)).toBe(false);
    expect(alive.webContents.loadURL).not.toHaveBeenCalled();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("ignores ERR_ABORTED navigation aborts without logging a warning", async () => {
    const warn = vi.spyOn(getLogger(), "warn").mockImplementation(() => undefined);
    const win = fakeWindow();
    const aborted = Object.assign(new Error("ERR_ABORTED"), { code: "ERR_ABORTED", errno: -3 });
    win.webContents.loadURL.mockRejectedValueOnce(aborted);
    const link = parseDeepLink("allora://app/bot-42")!;
    expect(navigateWindowToDeepLink(win, link, "https://allora.example")).toBe(true);
    await flush();
    expect(warn).not.toHaveBeenCalled();
  });

  it("logs unexpected load failures through bestEffort", async () => {
    const warn = vi.spyOn(getLogger(), "warn").mockImplementation(() => undefined);
    const win = fakeWindow();
    const failure = new Error("ERR_CONNECTION_REFUSED");
    win.webContents.loadURL.mockRejectedValueOnce(failure);
    const link = parseDeepLink("allora://app/bot-42")!;
    expect(navigateWindowToDeepLink(win, link, "https://allora.example")).toBe(true);
    await vi.waitFor(() => {
      expect(warn).toHaveBeenCalledWith("best effort failed: navigate to desktop deep link", {
        error: failure,
      });
    });
  });
});
