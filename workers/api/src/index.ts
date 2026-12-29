import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppEnv, Env } from "./env.ts";
import { ApiError } from "./lib/http.ts";
import { renderPage, renderSitemap } from "./lib/page.ts";
import { sameOriginOnly, securityHeaders } from "./lib/security.ts";
import { announceStarts } from "./lib/starts.ts";
import { tidy } from "./lib/tidy.ts";
import { adminRoutes } from "./routes/admin.ts";
import { authRoutes } from "./routes/auth.ts";
import { crewRoutes } from "./routes/crew.ts";
import { meRoutes } from "./routes/me.ts";
import { passRoutes } from "./routes/pass.ts";
import { playRoutes } from "./routes/play.ts";
import { publicRoutes } from "./routes/public.ts";
import { squadRoutes } from "./routes/squad.ts";

export { DholRoom } from "./do/dhol.ts";
export { LiveHub } from "./do/live.ts";

const MAX_BODY_BYTES = 64 * 1024;
/** The same text as in wrangler.jsonc. */
const EVERY_MINUTE = "* * * * *";
const ANDROID_PACKAGE = "space.campusloop.bitotsav";

const api = new Hono<AppEnv>()
  .use(sameOriginOnly)
  .use(
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: () => {
        throw new ApiError(413, "too_big", "That is too much data in one go.");
      },
    }),
  )
  .use(async (c, next) => {
    await next();
    if (c.res.status !== 101) c.header("Cache-Control", "no-store");
  })
  .route("/", publicRoutes)
  .route("/auth", authRoutes)
  .route("/me", meRoutes)
  .route("/pass", passRoutes)
  .route("/squad", squadRoutes)
  .route("/play", playRoutes)
  .route("/crew", crewRoutes)
  .route("/admin", adminRoutes)
  .all("*", () => {
    throw new ApiError(404, "not_found", "Nothing here.");
  });

const app = new Hono<AppEnv>()
  .use(securityHeaders)
  .use(async (c, next) => {
    // The zone serves other sites too, so the move to HTTPS happens here and not in its settings.
    // Only Cloudflare's edge sends this header, so local servers stay on HTTP.
    if (!c.req.header("CF-Visitor")?.includes('"scheme":"http"')) return next();
    const url = new URL(c.req.url);
    return c.redirect(`${c.env.ORIGIN}${url.pathname}${url.search}`, 308);
  })
  .route("/api", api)
  .get("/robots.txt", (c) => c.text(`User-agent: *\nDisallow: /api/\nDisallow: /s/\nSitemap: ${c.env.ORIGIN}/sitemap.xml\n`))
  .get("/sitemap.xml", renderSitemap)
  .get("/.well-known/assetlinks.json", (c) => {
    const target = { namespace: "android_app", package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: [c.env.ANDROID_CERT_SHA256] };
    return c.json(c.env.ANDROID_CERT_SHA256 ? [{ relation: ["delegate_permission/common.handle_all_urls"], target }] : []);
  })
  .get("*", async (c) => {
    // Paths with a file extension are files; everything else is a page in the app.
    if (/\.\w+$/.test(c.req.path) && !c.req.path.startsWith("/s/")) return c.env.ASSETS.fetch(c.req.raw);
    return renderPage(c);
  });

app.onError((error, c) => {
  if (error instanceof ApiError) return c.json({ ok: false, error: { code: error.code, message: error.message } }, error.status);
  console.error("unhandled", c.req.method, c.req.path, error.stack ?? error.message);
  return c.json({ ok: false, error: { code: "server_error", message: "Something broke on our side. Try again." } }, 500);
});

export default {
  fetch: app.fetch,
  scheduled: (event, env, ctx) => ctx.waitUntil(event.cron === EVERY_MINUTE ? announceStarts(env) : tidy(env)),
} satisfies ExportedHandler<Env>;
