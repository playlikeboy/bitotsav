import { profileSchema } from "@bitotsav/shared";
import { Hono } from "hono";
import type { AppEnv, Env } from "../env.ts";
import { hmac } from "../lib/crypto.ts";
import { ApiError, ok, readBody } from "../lib/http.ts";
import { findSquad, toMe } from "../lib/rows.ts";
import { endSession, limitWrites, requireRole } from "../lib/session.ts";
import { getSettings } from "../lib/settings.ts";
import { promoteWaitlist } from "../lib/waitlist.ts";

const findPassState = (env: Env, userId: string) =>
  env.DB.prepare("SELECT id, status FROM passes WHERE user_id = ?").bind(userId).first<{ id: string; status: string }>();

export const meRoutes = new Hono<AppEnv>()
  .use(requireRole("attendee"), limitWrites)
  .put("/", async (c) => {
    const user = c.get("user");
    const profile = await readBody(c, profileSchema);
    const isBit = user.is_bit === 1;
    if (isBit && !profile.roll) throw new ApiError(422, "invalid_input", "Enter your roll number.");
    if (!isBit && !profile.college) throw new ApiError(422, "invalid_input", "Enter your college.");
    const squad = await findSquad(c.env, user.id);
    // Squads must be from one college, so it is fixed once you are in one.
    const college = isBit || squad ? user.college : (profile.college ?? null);
    const next = { ...user, name: profile.name, phone: profile.phone, college, roll: profile.roll ?? null };
    const hasChanged = next.name !== user.name || next.college !== user.college || next.roll !== user.roll;
    if (hasChanged && (await findPassState(c.env, user.id))) {
      throw new ApiError(409, "pass_made", "Your pass carries these details, so only the help desk can change them. Take your college ID.");
    }
    await c.env.DB.prepare("UPDATE users SET name = ?, phone = ?, college = ?, roll = ? WHERE id = ?")
      .bind(next.name, next.phone, next.college, next.roll, user.id)
      .run();
    return ok(c, await toMe(c.env, next));
  })
  .delete("/", async (c) => {
    const user = c.get("user");
    const pass = await findPassState(c.env, user.id);
    if (pass?.status === "revoked") {
      throw new ApiError(409, "pass_cancelled", "Your pass was cancelled, so this account is kept until the fest is over. Ask the help desk.");
    }
    const squad = await findSquad(c.env, user.id);
    const isLeader = squad?.leaderId === user.id;
    if (squad && isLeader && squad.members.length > 1) {
      throw new ApiError(409, "leads_squad", "You lead a squad with other people in it. Remove them first.");
    }
    if (squad && !isLeader && squad.entries.some((entry) => !entry.isOver && entry.memberIds.includes(user.id))) {
      throw new ApiError(409, "in_event", "Your squad leader has you down for an event. Ask them to take you out first.");
    }
    await c.env.DB.batch([
      ...(squad && isLeader ? [c.env.DB.prepare("DELETE FROM squads WHERE id = ?").bind(squad.id)] : []),
      ...(pass?.status === "active"
        ? [c.env.DB.prepare("INSERT INTO voided (pass_id, email_hash, at) VALUES (?, ?, ?)").bind(pass.id, await hmac(c.env, "voided", user.email), Date.now())]
        : []),
      c.env.DB.prepare("DELETE FROM otps WHERE email = ?").bind(user.email),
      c.env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id),
    ]);
    await promoteWaitlist(c.env, await getSettings(c.env));
    await endSession(c);
    return ok(c, { deleted: true });
  });
