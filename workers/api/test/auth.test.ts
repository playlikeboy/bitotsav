import { env } from "cloudflare:workers";
import type { Me } from "@bitotsav/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { call, outbox, person, raw } from "./helpers.ts";

const codeFor = (email: string) => outbox.findLast((mail) => mail.to === email)?.text.match(/\d{6}/)?.[0] ?? "";
const LAPTOP = "__Host-otp=laptop";
const ask = (email: string, browser = LAPTOP) => call("/auth/otp", { method: "POST", body: { email, turnstile: "token" }, cookie: browser });
const verify = (email: string, code: string, cookie = LAPTOP) => call<Me>("/auth/verify", { method: "POST", body: { email, code }, cookie });
const sessionOf = (headers: Headers) => headers.get("Set-Cookie")?.match(/__Host-sid=[\w-]{20,}/)?.[0] ?? "";
const wrongCode = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

let isHuman = true;
beforeEach(() => {
  isHuman = true;
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ success: isHuman }));
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("signing in with an emailed code", () => {
  it("signs a BIT student in, marks them as BIT, and sets a locked-down cookie", async () => {
    const email = "newbie@bitmesra.ac.in";
    expect((await ask(" Newbie@BITMESRA.ac.in ")).status).toBe(200);
    const signedIn = await verify(email, codeFor(email));
    expect(signedIn.data).toMatchObject({ email, isBit: true, college: "BIT Mesra", role: "attendee", xp: 0 });
    const cookie = signedIn.headers.get("Set-Cookie") ?? "";
    for (const flag of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"]) expect(cookie).toContain(flag);
    expect(cookie).not.toContain("Domain");
    expect((await call<Me>("/auth/me", { cookie: sessionOf(signedIn.headers) })).data.email).toBe(email);
  });

  it("does not treat look-alike domains as BIT", async () => {
    for (const email of ["a@evil-bitmesra.ac.in", "a@bitmesra.ac.in.evil.com"]) {
      await ask(email);
      expect((await verify(email, codeFor(email))).data.isBit).toBe(false);
    }
  });

  it("makes listed people admins whatever the letter case", async () => {
    await ask("boss@example.com");
    expect((await verify("boss@example.com", codeFor("boss@example.com"))).data.role).toBe("admin");
  });

  it("takes the admin role back at the next sign-in from people who left the list", async () => {
    await ask("former@example.com");
    await verify("former@example.com", codeFor("former@example.com"));
    await env.DB.prepare("UPDATE users SET role = 'admin' WHERE email = 'former@example.com'").run();
    await env.DB.prepare("DELETE FROM otps").run();
    await ask("former@example.com");
    expect((await verify("former@example.com", codeFor("former@example.com"))).data.role).toBe("attendee");
    expect(await env.DB.prepare("SELECT role FROM users WHERE email = 'former@example.com'").first("role")).toBe("attendee");
  });

  it("refuses to send without a passed browser check", async () => {
    isHuman = false;
    const refused = await ask("robot@example.com");
    expect(refused.error?.code).toBe("not_human");
    expect(codeFor("robot@example.com")).toBe("");
  });

  it("locks a code after five wrong guesses, even for the right code", async () => {
    const email = "guess@example.com";
    await ask(email);
    const code = codeFor(email);
    for (let i = 0; i < 5; i++) expect((await verify(email, wrongCode(code))).error?.code).toBe("wrong_code");
    expect((await verify(email, code)).error?.code).toBe("code_expired");
  });

  it("does not let parallel guesses beat the attempt limit", async () => {
    const email = "burst@example.com";
    await ask(email);
    const wrong = wrongCode(codeFor(email));
    const replies = await Promise.all(Array.from({ length: 20 }, () => verify(email, wrong)));
    expect(replies.filter((reply) => reply.error?.code === "wrong_code")).toHaveLength(5);
  });

  it("uses each code once, even when two devices race", async () => {
    const email = "twice@example.com";
    await ask(email);
    const code = codeFor(email);
    const replies = await Promise.all([verify(email, code), verify(email, code)]);
    expect(replies.map((reply) => reply.status).sort()).toEqual([200, 401]);
    expect((await verify(email, code)).status).toBe(401);
  });

  it("refuses an expired code", async () => {
    const email = "late@example.com";
    await ask(email);
    await env.DB.prepare("UPDATE otps SET expires_at = ? WHERE email = ?")
      .bind(Date.now() - 1, email)
      .run();
    expect((await verify(email, codeFor(email))).error?.code).toBe("code_expired");
  });

  it("stops at five emails an hour, then allows more in the next hour", async () => {
    const email = "spam@example.com";
    for (let i = 0; i < 5; i++) expect((await ask(email)).status).toBe(200);
    expect((await ask(email)).error?.code).toBe("too_many_codes");
    await env.DB.prepare("UPDATE otps SET window_start = window_start - 3700000 WHERE email = ?").bind(email).run();
    expect((await ask(email)).status).toBe(200);
  });

  it("names the browser with a locked-down cookie", async () => {
    const reply = await call("/auth/otp", { method: "POST", body: { email: "fresh@example.com", turnstile: "token" } });
    const cookie = reply.headers.get("Set-Cookie") ?? "";
    expect(cookie).toMatch(/^__Host-otp=[\w-]{43};/);
    for (const flag of ["HttpOnly", "Secure", "SameSite=Lax"]) expect(cookie).toContain(flag);
  });

  it("does not let a stranger's guesses spend the code you asked for", async () => {
    const email = "target@example.com";
    await ask(email);
    const code = codeFor(email);
    for (let i = 0; i < 6; i++) expect((await verify(email, wrongCode(code), "__Host-otp=stranger")).error?.code).toBe("code_expired");
    expect((await verify(email, code, "__Host-otp=stranger")).status).toBe(401);
    expect((await verify(email, code)).status).toBe(200);
  });

  it("caps the emails one person can be sent, however many browsers ask", async () => {
    const email = "flooded@example.com";
    const statuses = [];
    for (let i = 0; i < 12; i++) statuses.push((await ask(email, `__Host-otp=browser-${i}`)).status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(10);
  });

  it("stops sending for the day at the daily limit", async () => {
    const { testEnv } = await import("./helpers.ts");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const limit = testEnv.EMAIL_DAILY_LIMIT;
    testEnv.EMAIL_DAILY_LIMIT = "0";
    try {
      expect((await ask("overflow@example.com")).error?.code).toBe("email_limit");
      expect(codeFor("overflow@example.com")).toBe("");
    } finally {
      testEnv.EMAIL_DAILY_LIMIT = limit;
    }
  });

  it("gives one inbox one account", async () => {
    await ask("Not.A.Real.Inbox+fest@googlemail.com");
    const first = await verify("notarealinbox@gmail.com", codeFor("notarealinbox@gmail.com"));
    expect(first.data.email).toBe("notarealinbox@gmail.com");
    await ask("n.o.t.a.real.inbox@gmail.com");
    expect((await verify("not.areal.inbox+2@gmail.com", codeFor("notarealinbox@gmail.com"))).data.id).toBe(first.data.id);
  });

  it("gives no hint about whether an email has an account", async () => {
    const known = await person();
    const [first, second] = await Promise.all([ask(known.email), ask("stranger@example.com")]);
    expect(first.data).toEqual(second.data);
  });

  it("slows one network down after too many sign-ins", async () => {
    // The limit is 120 a minute. 245 calls overflow it even if the minute turns over half way.
    const attempt = () => call("/auth/verify", { method: "POST", body: { email: "x@example.com", code: "000000" }, ip: "203.0.113.9" });
    const replies = await Promise.all(Array.from({ length: 245 }, attempt));
    expect(replies.some((reply) => reply.status === 429)).toBe(true);
  }, 30_000);

  it("reports a mail outage instead of pretending the code was sent", async () => {
    const { testEnv } = await import("./helpers.ts");
    vi.spyOn(testEnv.EMAIL, "send").mockRejectedValue(Object.assign(new Error("quota"), { code: "E_DAILY_LIMIT_EXCEEDED" }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await ask("down@example.com")).error?.code).toBe("email_down");
  });
});

describe("sessions", () => {
  it("stores only a hash of the session token", async () => {
    const email = "hash@example.com";
    await ask(email);
    const cookie = sessionOf((await verify(email, codeFor(email))).headers);
    const { results } = await env.DB.prepare("SELECT token_hash FROM sessions").all<{ token_hash: string }>();
    expect(results.some((row) => cookie.includes(row.token_hash))).toBe(false);
  });

  it("ends the session on the server when signing out", async () => {
    const someone = await person();
    expect((await someone.send("POST", "/auth/logout")).status).toBe(200);
    expect((await someone.get("/auth/me")).data).toBeNull();
  });

  it("replaces an old session when signing in again", async () => {
    const someone = await person();
    await ask(someone.email);
    await verify(someone.email, codeFor(someone.email), `${LAPTOP}; ${someone.cookie}`);
    expect((await someone.get("/auth/me")).data).toBeNull();
  });

  it("ignores expired and made-up sessions", async () => {
    const someone = await person();
    await env.DB.prepare("UPDATE sessions SET expires_at = 1 WHERE user_id = ?").bind(someone.id).run();
    expect((await someone.get("/pass")).status).toBe(401);
    expect((await call("/pass", { cookie: "__Host-sid=made-up" })).status).toBe(401);
  });
});

describe("requests from other sites", () => {
  it("refuses writes with a foreign, sibling or missing origin", async () => {
    const someone = await person();
    for (const origin of ["https://evil.example", "https://other.campusloop.space", "null", null]) {
      const reply = await call("/squad", { method: "POST", cookie: someone.cookie, origin, body: { name: "Forged squad" } });
      expect(reply.error?.code).toBe("bad_origin");
    }
  });

  it("refuses sockets opened by another site", async () => {
    const response = await raw("/api/live", { origin: "https://evil.example", headers: { Upgrade: "websocket" } });
    expect(response.status).toBe(403);
  });
});

describe("the profile", () => {
  const visitor = { name: "Ravi Oraon", phone: "+91 98765-43210", college: "Ranchi University" };

  it("cleans the phone number and needs a college from visitors", async () => {
    const someone = await person({ isBit: false, hasProfile: false });
    expect((await someone.send("PUT", "/me", { ...visitor, college: undefined })).status).toBe(422);
    expect((await someone.send<Me>("PUT", "/me", visitor)).data).toMatchObject({ phone: "9876543210", college: "Ranchi University" });
  });

  it("needs a roll number from BIT students and never lets them change college", async () => {
    const someone = await person({ hasProfile: false });
    expect((await someone.send("PUT", "/me", visitor)).error?.message).toBe("Enter your roll number.");
    expect((await someone.send<Me>("PUT", "/me", { ...visitor, roll: "btech/10234/22" })).data).toMatchObject({ college: "BIT Mesra", roll: "BTECH/10234/22" });
  });

  it("cannot be used to change role, email or anything else", async () => {
    const someone = await person({ isBit: false });
    const reply = await someone.send<Me>("PUT", "/me", { ...visitor, role: "admin", email: "boss@example.com", is_bit: 1, isBit: true });
    expect(reply.data).toMatchObject({ role: "attendee", email: someone.email, isBit: false });
  });

  it("rejects markup, control and invisible characters in names", async () => {
    const someone = await person({ isBit: false });
    for (const name of ["<img src=x>", "a\u0000b", "Asha\u202Egnp", "x", "y".repeat(61)]) {
      expect((await someone.send("PUT", "/me", { ...visitor, name })).status).toBe(422);
    }
    expect((await someone.send<Me>("PUT", "/me", { ...visitor, name: "आशा कुमारी" })).data.name).toBe("आशा कुमारी");
  });

  it("deletes the account and everything tied to it", async () => {
    const someone = await person();
    await someone.send("POST", "/squad", { name: `Gone ${someone.id.slice(0, 8)}` });
    expect((await someone.send("DELETE", "/me")).status).toBe(200);
    for (const [table, column] of [
      ["users", "id"],
      ["sessions", "user_id"],
      ["squad_members", "user_id"],
      ["squads", "leader_id"],
    ]) {
      expect(await env.DB.prepare(`SELECT 1 FROM ${table} WHERE ${column} = ?`).bind(someone.id).first()).toBeNull();
    }
  });
});
