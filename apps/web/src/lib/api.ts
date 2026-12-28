import { noteServerTime } from "./clock.ts";

export class ApiFailure extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

export const toFailure = (error: unknown): ApiFailure =>
  error instanceof ApiFailure ? error : new ApiFailure("app_error", error instanceof Error ? error.message : "Something went wrong.");

interface CallOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  timeoutMs?: number;
}

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

const TIMEOUT_MS = 15_000;
/** The server keeps shared answers for a moment. Someone who just changed something must see it. */
const SKIP_KEPT_MS = 5000;
let wroteAt = 0;

export async function api<T>(path: string, { method = "GET", body, timeoutMs = TIMEOUT_MS }: CallOptions = {}): Promise<T> {
  const init: RequestInit = { method, signal: AbortSignal.timeout(timeoutMs) };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { "Content-Type": "application/json" };
  } else if (Date.now() - wroteAt < SKIP_KEPT_MS) init.headers = { "Cache-Control": "no-cache" };
  const response = await fetch(`/api${path}`, init).catch(() => {
    throw new ApiFailure("offline", "No connection. Check your signal and try again.");
  });
  noteServerTime(response.headers.get("Date"));
  const reply = (await response.json().catch(() => null)) as Envelope<T> | null;
  if (!reply) throw new ApiFailure("bad_reply", "The server did not answer properly. Try again.", response.status);
  if (!reply.ok) throw new ApiFailure(reply.error.code, reply.error.message, response.status);
  if (method !== "GET") wroteAt = Date.now();
  return reply.data;
}
