import { rosterCheckSchema, rosterSchema } from "@bitotsav/shared";
import { Hono } from "hono";
import type { AppEnv } from "../env.ts";
import { ok, readBody } from "../lib/http.ts";
import { addToList, countListed, isListed, takeOffList } from "../lib/roster.ts";
import { audit } from "../lib/rows.ts";

/** The night pass list. Mounted under /admin, which lets only admins through. */
export const rosterRoutes = new Hono<AppEnv>()
  .get("/", async (c) => ok(c, { count: await countListed(c.env) }))
  .post("/", async (c) => {
    const { emails } = await readBody(c, rosterSchema);
    const added = await addToList(c.env, emails);
    await audit(c.env, c.get("user").id, "roster.add", null, { sent: emails.length, added }).run();
    return ok(c, { added });
  })
  .post("/remove", async (c) => {
    const { emails } = await readBody(c, rosterSchema);
    const outcome = await takeOffList(c.env, emails);
    await audit(c.env, c.get("user").id, "roster.remove", null, { sent: emails.length, ...outcome }).run();
    return ok(c, outcome);
  })
  /** A POST, so the email is not written into request logs. */
  .post("/check", async (c) => {
    const { email } = await readBody(c, rosterCheckSchema);
    const pass = await c.env.DB.prepare("SELECT p.status FROM passes p JOIN users u ON u.id = p.user_id WHERE u.email = ?").bind(email).first<{ status: string }>();
    return ok(c, { isListed: await isListed(c.env, email), pass: pass?.status ?? null });
  });
