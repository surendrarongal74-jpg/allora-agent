import * as z from "zod";
import { Id } from "../ids.js";

/** Most files one finished chat hands to the phone at once. */
export const THREAD_OFFLOAD_MAX_FILES = 200;
/** Most recent messages the phone sends back so the next run knows the conversation. */
export const THREAD_HYDRATE_MAX_MESSAGES = 40;
export const THREAD_HYDRATE_MAX_TEXT = 8_000;

/** The folder, relative to the bot's workspace home, that holds one chat's computer files. */
export function threadWorkspaceFolder(threadId: string): string {
  return `threads/${threadId}`;
}

export const ThreadOffloadManifestSchema = z.object({
  threadId: Id,
  /** No run is working, queued or waiting in this chat. */
  idle: z.boolean(),
  /** The newest message on the server, or -1 when it holds none. */
  lastSeq: z.number().int().min(-1),
  artifacts: z
    .array(
      z.object({
        id: Id,
        name: z.string(),
        mimeType: z.string(),
        size: z.number().int().nonnegative(),
      }),
    )
    .max(THREAD_OFFLOAD_MAX_FILES),
  workspace: z.object({
    /** The chat's folder on the bot's computer, relative to its workspace home. */
    folder: z.string(),
    /** False when the computer is not running, so its files cannot be read or removed now. */
    available: z.boolean(),
    files: z
      .array(z.object({ path: z.string(), size: z.number().int().nonnegative() }))
      .max(THREAD_OFFLOAD_MAX_FILES),
  }),
});
export type ThreadOffloadManifest = z.infer<typeof ThreadOffloadManifestSchema>;

export const ThreadOffloadInput = z.object({
  /** Remove messages up to and including this seq: the newest one the phone saved. */
  throughSeq: z.number().int().nonnegative(),
  /** Files the phone saved; only these are removed. */
  artifactIds: z.array(Id).max(THREAD_OFFLOAD_MAX_FILES),
  /** Workspace files the phone saved; the chat's folder goes only when it holds nothing else. */
  workspacePaths: z.array(z.string().min(1).max(1024)).max(THREAD_OFFLOAD_MAX_FILES),
});

export const ThreadOffloadResultSchema = z.object({
  ok: z.literal(true),
  messagesRemoved: z.number().int().nonnegative(),
  artifactsRemoved: z.number().int().nonnegative(),
  workspaceRemoved: z.boolean(),
});

export const ThreadHydrateInput = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        speaker: z.string().max(200).optional(),
        text: z.string().max(THREAD_HYDRATE_MAX_TEXT),
      }),
    )
    .max(THREAD_HYDRATE_MAX_MESSAGES),
});
