import { cookieOf, expect, ORIGIN, PEOPLE, test } from "../fixtures.ts";

test("pages carry strict security headers", async ({ request }) => {
  const headers = (await request.get("/")).headers();
  expect(headers["content-security-policy"]).toContain("script-src 'self' https://challenges.cloudflare.com");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).not.toContain("unsafe-inline");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["strict-transport-security"]).toContain("max-age=");
  expect(headers["permissions-policy"]).toContain("camera=(self)");
});

test("private data needs the right account", async ({ request }) => {
  for (const path of ["/api/pass", "/api/squad", "/api/crew/bundle", "/api/crew/stats", "/api/admin/overview", "/api/admin/people"]) {
    expect((await request.get(path)).status(), path).toBe(401);
  }
  const headers = { cookie: cookieOf("outsider") };
  for (const path of ["/api/crew/bundle", "/api/crew/stats", "/api/admin/overview", "/api/admin/people", "/api/admin/print/stamps"]) {
    expect((await request.get(path, { headers })).status(), path).toBe(403);
  }
  const crew = { cookie: cookieOf("crew") };
  expect((await request.get("/api/admin/people", { headers: crew })).status()).toBe(403);
  const promote = await request.patch("/api/admin/people/anyone", { headers: { ...headers, origin: ORIGIN }, data: { role: "admin" } });
  expect(promote.status()).toBe(403);
});

test("another site cannot act for a signed-in person", async ({ request }) => {
  const cookie = cookieOf("outsider");
  for (const origin of ["https://evil.example", "null", undefined]) {
    const reply = await request.post("/api/squad", { headers: { cookie, ...(origin && { origin }) }, data: { name: "Stolen" } });
    expect(reply.status(), String(origin)).toBe(403);
  }
});

test("public replies hold no emails, phones or answers", async ({ request }) => {
  const bodies = await Promise.all(["/api/now", "/api/events", "/api/leaderboard", "/api/wall", "/api/play/where"].map(async (path) => (await request.get(path)).text()));
  for (const body of bodies) {
    for (const { email } of Object.values(PEOPLE)) expect(body).not.toContain(email);
    expect(body).not.toContain("9876543210");
    expect(body).not.toMatch(/"(answer|placeId)":"[^"]+","at"/);
  }
});

test("the app is not listed with secrets or source maps", async ({ request }) => {
  for (const path of ["/.dev.vars", "/.env", "/wrangler.jsonc", "/package.json", "/.git/config", "/assets/", "/api/../.dev.vars"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});
