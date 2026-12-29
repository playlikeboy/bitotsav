import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { z } from "zod";
import type { AppContext } from "../env.ts";

export class ApiError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const ok = <T>(c: AppContext, data: T, status: ContentfulStatusCode = 200) => c.json({ ok: true as const, data }, status);

export async function readBody<S extends z.ZodType>(c: AppContext, schema: S): Promise<z.output<S>> {
  const raw = await c.req.json().catch(() => {
    throw new ApiError(400, "bad_json", "The request was not valid JSON.");
  });
  const parsed = schema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  const field = issue?.path.join(".");
  throw new ApiError(422, "invalid_input", field ? `${field}: ${issue?.message}` : (issue?.message ?? "Check the form."));
}

export const param = (c: AppContext, name: string) => {
  const value = c.req.param(name);
  if (!value || value.length > 64) throw new ApiError(404, "not_found", "Nothing here.");
  return value;
};

/** Durable Objects trust these headers, so a browser must never be able to set them. */
export function withoutInternal(source: Headers, internal: Record<string, string> = {}): Headers {
  const headers = new Headers(source);
  for (const name of ["X-User", "X-Who", "X-Audience", "Cookie"]) headers.delete(name);
  for (const [name, value] of Object.entries(internal)) headers.set(name, value);
  return headers;
}
