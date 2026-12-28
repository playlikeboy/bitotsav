import type { MiddlewareHandler } from "hono";
import type { AppContext, AppEnv } from "../env.ts";
import { ApiError } from "./http.ts";

const TURNSTILE = "https://challenges.cloudflare.com";

const CSP = [
  "default-src 'none'",
  `script-src 'self' ${TURNSTILE}`,
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self' blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  `frame-src ${TURNSTILE}`,
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export const securityHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  if (c.res.status === 101) return;
  const headers = new Headers(c.res.headers);
  headers.set("Content-Security-Policy", CSP);
  headers.set("Strict-Transport-Security", "max-age=31536000");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Permissions-Policy", "camera=(self), geolocation=(self), microphone=(), payment=(), usb=()");
  c.res = new Response(c.res.body, { status: c.res.status, headers });
};

const isOwnOrigin = (c: AppContext) => {
  const origin = c.req.header("Origin");
  return origin === c.env.ORIGIN || origin === new URL(c.req.url).origin;
};

/**
 * Cookies are SameSite=Lax. This also refuses any write or socket whose Origin is not
 * ours, which covers sibling subdomains that SameSite treats as the same site.
 */
export const sameOriginOnly: MiddlewareHandler<AppEnv> = async (c, next) => {
  const isRead = c.req.method === "GET" || c.req.method === "HEAD";
  const isSocket = c.req.header("Upgrade") === "websocket";
  if ((!isRead || isSocket) && !isOwnOrigin(c)) throw new ApiError(403, "bad_origin", "This request came from another site.");
  await next();
};
