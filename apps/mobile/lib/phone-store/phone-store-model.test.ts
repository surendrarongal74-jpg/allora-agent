import { describe, expect, it } from "vitest";
import type { MobileMessage, MobileSnapshot } from "../api/mobile-types";
import type { PhoneThreadArchive } from "./phone-store-model";
import {
  filesForMessage,
  hydrateMessages,
  snapshotIdle,
  withPhoneMessages,
} from "./phone-store-model";

function message(seq: number, role: "user" | "bot", text: string): MobileMessage {
  return {
    id: `m${seq}`,
    seq,
    role,
    blocks: [{ kind: "text", text }],
  } as MobileMessage;
}

function archive(overrides: Partial<PhoneThreadArchive> = {}): PhoneThreadArchive {
  return {
    version: 1,
    key: "k",
    target: "bot:b1",
    threadId: "t1",
    botId: "b1",
    throughSeq: 1,
    needsHydrate: true,
    savedAt: "2026-12-05T00:00:00.000Z",
    messages: [message(0, "user", "build the report"), message(1, "bot", "Done: report.pdf")],
    files: [],
    ...overrides,
  };
}

const snapshot = (messages: MobileMessage[]): MobileSnapshot => ({
  threadId: "t1",
  botId: "b1",
  messages,
  olderCursor: null,
  run: null,
});

describe("phone store", () => {
  it("puts the messages only the phone holds in front of the server's", () => {
    const shown = withPhoneMessages(snapshot([message(2, "user", "next")]), archive());
    expect(shown.messages.map((row) => row.seq)).toEqual([0, 1, 2]);
  });

  it("leaves another chat's snapshot alone", () => {
    const other = { ...snapshot([]), threadId: "t2" };
    expect(withPhoneMessages(other, archive())).toBe(other);
  });

  it("sends back the conversation as plain lines, newest last", () => {
    expect(hydrateMessages(archive())).toEqual([
      { role: "user", text: "build the report" },
      { role: "assistant", text: "Done: report.pdf" },
    ]);
  });

  it("restores the files a message names before the chat's other files", () => {
    const files = [
      {
        source: "artifact",
        ref: "a1",
        name: "report.pdf",
        mimeType: "application/pdf",
        size: 3,
        localName: "a",
      },
      {
        source: "workspace",
        ref: "threads/t1/notes.md",
        name: "notes.md",
        mimeType: "text/markdown",
        size: 3,
        localName: "w",
      },
    ] as const;
    const kept = archive({ files: [...files] });
    expect(filesForMessage(kept, "fix a typo in report.pdf").map((file) => file.ref)).toEqual([
      "a1",
    ]);
    expect(filesForMessage(kept, "keep going").map((file) => file.ref)).toEqual([
      "threads/t1/notes.md",
    ]);
  });

  it("waits while a run is still working", () => {
    const running = { ...snapshot([]), run: { status: "running" } } as MobileSnapshot;
    expect(snapshotIdle(running)).toBe(false);
    expect(snapshotIdle(snapshot([]))).toBe(true);
  });
});
