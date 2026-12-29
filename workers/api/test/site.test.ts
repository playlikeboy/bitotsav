import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type LiveHub, liveHub } from "../src/do/live.ts";
import { getSettings, passExpiryDay, saveSettings } from "../src/lib/settings.ts";
import { tidy } from "../src/lib/tidy.ts";
import { call, ORIGIN, type Person, person, raw, scan, withPass } from "./helpers.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("pages", () => {
  it("moves plain HTTP to HTTPS", async () => {
    const visit = (scheme: string) => raw("/events?q=1", { headers: { "CF-Visitor": `{"scheme":"${scheme}"}` } });
    const plain = await visit("http");
    expect([plain.status, plain.headers.get("Location")]).toEqual([308, `${ORIGIN}/events?q=1`]);
    expect((await visit("https")).status).toBe(200);
  });

  it("sends security headers on pages, API replies and errors", async () => {
    for (const path of ["/", "/api/health", "/api/nope", "/nope"]) {
      const { headers } = await raw(path);
      expect(headers.get("Content-Security-Policy")).toContain("default-src 'none'");
      expect(headers.get("Content-Security-Policy")).not.toContain("unsafe");
      expect(headers.get("X-Frame-Options")).toBe("DENY");
      expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(headers.get("Strict-Transport-Security")).toContain("max-age");
    }
  });

  it("gives each page its own title, card and canonical link", async () => {
    const [event] = (await call<{ id: string; name: string }[]>("/events")).data;
    const html = await (await raw(`/events/${event?.id}`)).text();
    expect(html).toContain(`<title>${event?.name} at Bitotsav</title>`);
    expect(html).toContain(`href="${ORIGIN}/events/${event?.id}"`);
    expect(html).toContain(`content="${ORIGIN}/og.png"`);
  });

  it("answers unknown pages with 404 and keeps private pages out of search", async () => {
    expect((await raw("/events/no-such-event")).status).toBe(404);
    expect((await raw("/constructor")).status).toBe(404);
    expect((await raw("/login")).status).toBe(200);
    expect(await (await raw("/admin")).text()).toContain("noindex");
    expect(await (await raw("/events")).text()).not.toContain("noindex");
  });

  it("escapes event text in the page head", async () => {
    await env.DB.prepare(
      "UPDATE events SET name = '</title><script>alert(1)</script>', about = '\"><script>x</script>' WHERE id = (SELECT id FROM events LIMIT 1)",
    ).run();
    const { id } = (await env.DB.prepare("SELECT id FROM events LIMIT 1").first<{ id: string }>()) ?? { id: "" };
    const html = await (await raw(`/events/${id}`)).text();
    expect(html).toContain("<title>&lt;/title&gt;&lt;script&gt;");
    // Inside a quoted attribute only the quote matters.
    expect(html).toContain('content="&quot;><script>x</script>"');
  });

  it("adds festival data for search engines only once the dates are known", async () => {
    expect(await (await raw("/")).text()).not.toContain("ld+json");
    await saveSettings(env, { ...(await getSettings(env)), startDate: "2027-03-19" });
    expect(await (await raw("/")).text()).toContain('"endDate":"2027-03-21"');
    await saveSettings(env, { ...(await getSettings(env)), startDate: null });
  });

  it("serves robots, the sitemap and the Android link file", async () => {
    expect(await (await raw("/robots.txt")).text()).toContain("Disallow: /api/");
    const sitemap = await (await raw("/sitemap.xml")).text();
    expect(sitemap).toContain(`<loc>${ORIGIN}/events</loc>`);
    expect(sitemap).not.toContain("/admin");
    expect(Array.isArray(await (await raw("/.well-known/assetlinks.json")).json())).toBe(true);
  });
});

describe("the API as a whole", () => {
  it("rejects bad JSON, oversized bodies and unknown routes politely", async () => {
    const someone = await person();
    expect((await someone.send("POST", "/squad", "{oops")).error?.code).toBe("bad_json");
    expect((await someone.send("POST", "/squad", { name: "x".repeat(70_000) })).status).toBe(413);
    expect((await call("/nope")).error?.code).toBe("not_found");
  });

  it("hides internal errors and never caches replies", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(env.DB, "prepare").mockImplementation(() => {
      throw new Error("secret table name");
    });
    const reply = await call("/events", FRESH);
    expect(reply.status).toBe(500);
    expect(await reply.response.text()).not.toContain("secret");
    vi.restoreAllMocks();
    expect((await call("/events")).headers.get("Cache-Control")).toBe("no-store");
  });

  it("slows down one account that writes too fast", async () => {
    const someone = await person();
    const replies = await Promise.all(Array.from({ length: 125 }, () => someone.send("POST", "/pass/device")));
    expect(replies.some((reply) => reply.status === 429)).toBe(true);
  }, 30_000);
});

/** Skips the copy the Worker keeps for two seconds. */
const FRESH = { headers: { "Cache-Control": "no-cache" } };

describe("the wall", () => {
  it("has room for people without a pass, once they give their name", async () => {
    const [named, blank] = [await person(), await person({ hasProfile: false })];
    const seedOf = async (who: Person) => (await who.get<{ seed: string }>("/pass")).data.seed;
    const { data } = await call<{ creatures: { seed: string }[] }>("/wall", FRESH);
    const seeds = data.creatures.map((creature) => creature.seed);
    expect(seeds).toContain(await seedOf(named));
    expect(seeds).not.toContain(await seedOf(blank));
  });

  it("shows creatures that cannot be traced to people", async () => {
    const someone = await person();
    const { pass } = await withPass(someone);
    const { data } = await call<{ creatures: { seed: string; stamps: number }[]; total: number }>("/wall", FRESH);
    expect(data.total).toBeGreaterThan(0);
    const mine = (await someone.get<{ seed: string }>("/pass")).data.seed;
    expect(data.creatures.map((creature) => creature.seed)).toContain(mine);
    expect(JSON.stringify(data)).not.toContain(someone.id);
    expect(JSON.stringify(data)).not.toContain(pass.id);
  });
});

describe("live updates", () => {
  const listen = async (path: string, cookie?: string, headers = {}) => {
    const { webSocket } = await raw(path, { cookie, headers: { Upgrade: "websocket", ...headers } });
    if (!webSocket) throw new Error("No socket");
    const seen: string[] = [];
    webSocket.addEventListener("message", (event) => {
      seen.push(event.data as string);
    });
    webSocket.accept();
    return { seen, socket: webSocket };
  };

  it("sends crowd counts to crew and never to someone pretending to be crew", async () => {
    const crew = await person({ role: "crew" });
    const inside = await listen("/api/crew/live", crew.cookie);
    const outside = await listen("/api/live", undefined, { "X-Audience": "crew" });
    const { qr } = await withPass(await person());
    await scan(crew, { payload: await qr() });
    await vi.waitFor(() => expect(inside.seen.some((message) => message.includes('"crowd"'))).toBe(true));
    await liveHub(env).broadcast({ type: "events" });
    await vi.waitFor(() => expect(outside.seen).toEqual(['{"type":"events"}']));
    inside.socket.close();
    outside.socket.close();
  });

  it("reports how busy the arena is without giving a number", async () => {
    await saveSettings(env, { ...(await getSettings(env)), arenaCapacity: 1 });
    const crew = await person({ role: "crew" });
    const { qr } = await withPass(await person());
    await scan(crew, { payload: await qr() });
    expect((await call<{ arena: string }>("/now", FRESH)).data.arena).toBe("full");
    await saveSettings(env, { ...(await getSettings(env)), arenaCapacity: 5000 });
    expect((await call<{ arena: string }>("/now", FRESH)).data.arena).toBe("quiet");
  });
});

describe("push alerts", () => {
  let owner: Person;
  beforeAll(async () => {
    owner = await person();
  });
  const subscribe = (endpoint: string, who = owner) => who.send("POST", "/push", { endpoint });

  it("needs an account and keeps the five newest phones of each", async () => {
    expect((await call("/push", { method: "POST", body: { endpoint: "https://fcm.googleapis.com/fcm/send/x" } })).status).toBe(401);
    const collector = await person();
    for (let i = 0; i < 8; i++) await subscribe(`https://fcm.googleapis.com/fcm/send/phone-${i}`, collector);
    const { results } = await env.DB.prepare("SELECT endpoint FROM push_subscriptions WHERE user_id = ? ORDER BY id").bind(collector.id).all<{ endpoint: string }>();
    expect(results.map((row) => row.endpoint.at(-1))).toEqual(["3", "4", "5", "6", "7"]);
  });

  it("only accepts real browser push services", async () => {
    const bad = [
      "http://fcm.googleapis.com/x",
      "https://evil.example/x",
      "https://fcm.googleapis.com.evil.example/x",
      "https://fcm.googleapis.com:8443/x",
      "https://user@fcm.googleapis.com/x",
      "https://169.254.169.254/latest",
      "https://a.b.notify.windows.com/x",
    ];
    for (const endpoint of bad) expect((await subscribe(endpoint)).error?.code, endpoint).toBe("bad_endpoint");
    expect((await subscribe("https://fcm.googleapis.com/fcm/send/abc")).status).toBe(200);
  });

  it("alerts every phone once and forgets phones that are gone", async () => {
    await env.DB.prepare("DELETE FROM push_subscriptions").run();
    await subscribe("https://fcm.googleapis.com/fcm/send/alive");
    await subscribe("https://updates.push.services.mozilla.com/wpush/gone");
    const calls: Request[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const request = new Request(input as string, init as RequestInit);
      calls.push(request);
      return new Response(null, { status: request.url.endsWith("gone") ? 410 : 201 });
    });
    const hub = liveHub(env);
    await runInDurableObject(hub, (instance: LiveHub) => instance.startPush());
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    while (await runDurableObjectAlarm(hub));
    expect(calls).toHaveLength(2);
    expect(calls[0]?.headers.get("Authorization")).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/);
    expect(await calls[0]?.text()).toBe("");
    const { results } = await env.DB.prepare("SELECT endpoint FROM push_subscriptions").all<{ endpoint: string }>();
    expect(results.map((row) => row.endpoint)).toEqual(["https://fcm.googleapis.com/fcm/send/alive"]);
  });

  it("starts again from the first phone when a second alert interrupts a run", async () => {
    await env.DB.prepare("DELETE FROM push_subscriptions").run();
    await subscribe("https://fcm.googleapis.com/fcm/send/patient");
    let calls = 0;
    await runInDurableObject(liveHub(env), async (instance: LiveHub, state) => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
        calls += 1;
        // The second alert lands while the first is still being delivered.
        if (calls === 1) await instance.startPush();
        return new Response(null, { status: 201 });
      });
      await instance.startPush();
      await instance.alarm();
      expect(await state.storage.get("pushCursor")).toBe(0);
      await instance.alarm();
      await instance.alarm();
      expect(await state.storage.get("pushCursor")).toBeUndefined();
      await state.storage.deleteAlarm();
    });
    expect(calls).toBe(2);
  });

  it("unsubscribes", async () => {
    await subscribe("https://web.push.apple.com/bye");
    await owner.send("DELETE", "/push", { endpoint: "https://web.push.apple.com/bye" });
    expect(await env.DB.prepare("SELECT 1 FROM push_subscriptions WHERE endpoint LIKE '%bye'").first()).toBeNull();
  });
});

describe("forgetting personal details", () => {
  const phoneOf = async (id: string) => (await env.DB.prepare("SELECT phone FROM users WHERE id = ?").bind(id).first<{ phone: string | null }>())?.phone;

  it("keeps details during the fest and clears them 90 days after", async () => {
    const someone = await person();
    await saveSettings(env, { ...(await getSettings(env)), startDate: "2027-03-19", days: 3 });
    await tidy(env, Date.parse("2027-04-30"));
    expect(await phoneOf(someone.id)).toBe("9876543210");
    await tidy(env, Date.parse("2027-06-22"));
    expect(await phoneOf(someone.id)).toBeNull();
    expect(await env.DB.prepare("SELECT 1 FROM scans").first()).toBeNull();
  });

  it("ends passes after the last night", async () => {
    const settings = { ...(await getSettings(env)), startDate: "2027-03-19", days: 3 };
    expect(passExpiryDay(settings, Date.now()) * 86_400_000).toBe(Date.parse("2027-03-22"));
  });
});
