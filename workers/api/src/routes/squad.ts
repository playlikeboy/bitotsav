import { entrySchema, eventsOverlap, SQUAD_MAX, type SquadView, squadJoinSchema, squadNameSchema } from "@bitotsav/shared";
import { Hono } from "hono";
import type { AppContext, AppEnv } from "../env.ts";
import { ApiError, ok, param, readBody } from "../lib/http.ts";
import { findEvent, findSquad, listEvents } from "../lib/rows.ts";
import { limitWrites, requireRole } from "../lib/session.ts";

/** 30 symbols without look-alikes. Random bytes of 240 and over are redrawn so each is equally likely. */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE_LENGTH = 6;
const UNBIASED_BYTES = 240;

function newSquadCode(): string {
  let code = "";
  while (code.length < CODE_LENGTH) {
    const byte = crypto.getRandomValues(new Uint8Array(1))[0] as number;
    if (byte < UNBIASED_BYTES) code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }
  return code;
}

const requireProfile = (c: AppContext) => {
  const user = c.get("user");
  if (!user.name || !user.phone || !user.college) throw new ApiError(409, "profile_needed", "Add your name, phone and college first.");
  return user;
};

async function requireLed(c: AppContext): Promise<SquadView> {
  const squad = await findSquad(c.env, c.get("user").id);
  if (!squad) throw new ApiError(404, "no_squad", "You are not in a squad.");
  if (squad.leaderId !== c.get("user").id) throw new ApiError(403, "leader_only", "Only the squad leader can do this.");
  return squad;
}

const isUniqueError = (error: unknown, column: string) => String((error as Error).message).includes(`UNIQUE constraint failed: ${column}`);

export const squadRoutes = new Hono<AppEnv>()
  .use(requireRole("attendee"), limitWrites)
  .get("/", async (c) => ok(c, await findSquad(c.env, c.get("user").id)))
  .post("/", async (c) => {
    const user = requireProfile(c);
    const { name } = await readBody(c, squadNameSchema);
    const id = crypto.randomUUID();
    const now = Date.now();
    try {
      await c.env.DB.batch([
        c.env.DB.prepare("INSERT INTO squads (id, name, code, leader_id, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, name, newSquadCode(), user.id, now),
        c.env.DB.prepare("INSERT INTO squad_members (user_id, squad_id, joined_at) VALUES (?, ?, ?)").bind(user.id, id, now),
      ]);
    } catch (error) {
      if (isUniqueError(error, "squads.name")) throw new ApiError(409, "name_taken", "Another squad has that name.");
      if (isUniqueError(error, "squad_members.user_id")) throw new ApiError(409, "in_squad", "You are already in a squad.");
      throw error;
    }
    return ok(c, await findSquad(c.env, user.id), 201);
  })
  .post("/join", async (c) => {
    const user = requireProfile(c);
    const { code } = await readBody(c, squadJoinSchema);
    const target = await c.env.DB.prepare("SELECT s.id, u.college, u.is_bit FROM squads s JOIN users u ON u.id = s.leader_id WHERE s.code = ?")
      .bind(code)
      .first<{ id: string; college: string; is_bit: number }>();
    if (!target) throw new ApiError(404, "bad_code", "No squad has that code.");
    if (target.is_bit !== user.is_bit || target.college.toLowerCase() !== user.college?.toLowerCase()) {
      throw new ApiError(403, "other_college", `Everyone in a squad must be from one college. This one is from ${target.college}.`);
    }
    try {
      const { meta } = await c.env.DB.prepare(
        `INSERT INTO squad_members (user_id, squad_id, joined_at)
         SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM squad_members WHERE squad_id = ?2) < ?4`,
      )
        .bind(user.id, target.id, Date.now(), SQUAD_MAX)
        .run();
      if (!meta.changes) throw new ApiError(409, "squad_full", `That squad already has ${SQUAD_MAX} people.`);
    } catch (error) {
      if (isUniqueError(error, "squad_members.user_id")) throw new ApiError(409, "in_squad", "You are already in a squad.");
      throw error;
    }
    return ok(c, await findSquad(c.env, user.id));
  })
  .delete("/members/:id", async (c) => {
    const user = c.get("user");
    const memberId = param(c, "id");
    const squad = await findSquad(c.env, user.id);
    if (!squad?.members.some((member) => member.id === memberId)) throw new ApiError(404, "not_member", "That person is not in your squad.");
    if (squad.leaderId !== user.id && memberId !== user.id) throw new ApiError(403, "leader_only", "Only the squad leader can remove people.");
    if (memberId === squad.leaderId) {
      if (squad.members.length > 1) throw new ApiError(409, "leads_squad", "Remove everyone else before closing the squad.");
      if (squad.points > 0) throw new ApiError(409, "has_points", "This squad has points on the board, so it cannot be closed.");
      await c.env.DB.prepare("DELETE FROM squads WHERE id = ?").bind(squad.id).run();
      return ok(c, null);
    }
    if (squad.entries.some((entry) => !entry.isOver && entry.memberIds.includes(memberId))) {
      throw new ApiError(409, "in_event", "They are down for an event. Change that event's line-up first.");
    }
    await c.env.DB.prepare("DELETE FROM squad_members WHERE user_id = ? AND squad_id = ?").bind(memberId, squad.id).run();
    return ok(c, await findSquad(c.env, user.id));
  })
  .put("/events/:id", async (c) => {
    const squad = await requireLed(c);
    const event = await findEvent(c.env, param(c, "id"));
    if (!event) throw new ApiError(404, "no_event", "That event does not exist.");
    if (event.status === "done" || event.status === "cancelled") throw new ApiError(409, "event_closed", "Registration for this event is over.");
    const memberIds = [...new Set((await readBody(c, entrySchema)).memberIds)];
    if (memberIds.some((id) => !squad.members.some((member) => member.id === id))) {
      throw new ApiError(422, "not_member", "Everyone playing must be in your squad.");
    }
    if (memberIds.length < event.teamMin || memberIds.length > event.teamMax) {
      const size = event.teamMin === event.teamMax ? `${event.teamMin}` : `${event.teamMin} to ${event.teamMax}`;
      throw new ApiError(422, "team_size", `${event.name} needs ${size} ${event.teamMax === 1 ? "person" : "people"}.`);
    }
    await c.env.DB.prepare(
      `INSERT INTO entries (event_id, squad_id, member_ids, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (event_id, squad_id) DO UPDATE SET member_ids = excluded.member_ids`,
    )
      .bind(event.id, squad.id, JSON.stringify(memberIds), Date.now())
      .run();
    const others = await listEvents(c.env);
    const clashes = squad.entries
      .filter((entry) => entry.eventId !== event.id && entry.memberIds.some((id) => memberIds.includes(id)))
      .flatMap((entry) => others.filter((other) => other.id === entry.eventId && eventsOverlap(other, event)))
      .map((other) => other.name);
    return ok(c, { squad: await findSquad(c.env, c.get("user").id), clashes });
  })
  .delete("/events/:id", async (c) => {
    const squad = await requireLed(c);
    await c.env.DB.prepare("DELETE FROM entries WHERE event_id = ? AND squad_id = ?").bind(param(c, "id"), squad.id).run();
    return ok(c, await findSquad(c.env, c.get("user").id));
  });
