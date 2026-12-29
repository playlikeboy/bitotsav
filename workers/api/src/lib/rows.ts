import type { AlertKind, Announcement, FestEvent, Me, SquadView } from "@bitotsav/shared";
import type { Env, UserRow } from "../env.ts";

interface EventRow {
  id: string;
  name: string;
  category: FestEvent["category"];
  organizer: string;
  about: string;
  description: string;
  venue: string;
  place_id: string | null;
  day: number;
  starts_at: string;
  ends_at: string;
  team_min: number;
  team_max: number;
  points: string | null;
  rules: string;
  judging: string;
  status: FestEvent["status"];
  notice: string | null;
}

const toEvent = (row: EventRow): FestEvent => ({
  id: row.id,
  name: row.name,
  category: row.category,
  organizer: row.organizer,
  about: row.about,
  description: row.description,
  venue: row.venue,
  placeId: row.place_id,
  day: row.day,
  startsAt: row.starts_at,
  endsAt: row.ends_at,
  teamMin: row.team_min,
  teamMax: row.team_max,
  points: row.points ? JSON.parse(row.points) : null,
  rules: JSON.parse(row.rules),
  judging: JSON.parse(row.judging),
  status: row.status,
  notice: row.notice,
});

export async function listEvents(env: Env): Promise<FestEvent[]> {
  const { results } = await env.DB.prepare("SELECT * FROM events ORDER BY day, starts_at < '05:00', starts_at, name").all<EventRow>();
  return results.map(toEvent);
}

export async function findEvent(env: Env, id: string): Promise<FestEvent | null> {
  const row = await env.DB.prepare("SELECT * FROM events WHERE id = ?").bind(id).first<EventRow>();
  return row && toEvent(row);
}

interface AlertRow {
  id: number;
  title: string;
  body: string;
  kind: AlertKind;
  url: string | null;
  urgent: number;
  created_at: number;
}

/** Newest first. Leave the kind out for news and event starts together. */
export async function listAlerts(env: Env, limit: number, kind: AlertKind | null = null): Promise<Announcement[]> {
  const { results } = await env.DB.prepare(
    "SELECT id, title, body, kind, url, urgent, created_at FROM announcements WHERE ?1 IS NULL OR kind = ?1 ORDER BY id DESC LIMIT ?2",
  )
    .bind(kind, limit)
    .all<AlertRow>();
  return results.map(({ urgent, created_at, ...row }) => ({ ...row, toPhones: urgent === 1, createdAt: created_at }));
}

export const STAMP_XP = 10;

export async function toMe(env: Env, user: UserRow): Promise<Me> {
  const row = await env.DB.prepare(
    `SELECT (SELECT COALESCE(SUM(xp), 0) FROM scores WHERE user_id = ?1)
          + (SELECT COUNT(*) * ?2 FROM stamps WHERE user_id = ?1) AS xp,
            EXISTS (SELECT 1 FROM passes WHERE user_id = ?1) AS has_pass`,
  )
    .bind(user.id, STAMP_XP)
    .first<{ xp: number; has_pass: number }>();
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    college: user.college,
    roll: user.roll,
    isBit: user.is_bit === 1,
    role: user.role,
    hasPass: row?.has_pass === 1,
    xp: row?.xp ?? 0,
    shown: user.shown,
  };
}

export async function findSquad(env: Env, userId: string): Promise<SquadView | null> {
  const squad = await env.DB.prepare(`SELECT s.id, s.name, s.code, s.leader_id FROM squads s JOIN squad_members m ON m.squad_id = s.id WHERE m.user_id = ?`)
    .bind(userId)
    .first<{ id: string; name: string; code: string; leader_id: string }>();
  if (!squad) return null;
  const [members, entries, points] = await env.DB.batch<Record<string, unknown>>([
    env.DB.prepare("SELECT u.id, u.name FROM squad_members m JOIN users u ON u.id = m.user_id WHERE m.squad_id = ? ORDER BY m.joined_at").bind(squad.id),
    env.DB.prepare(
      `SELECT e.event_id, e.member_ids, ev.status IN ('done', 'cancelled') AS is_over
       FROM entries e JOIN events ev ON ev.id = e.event_id WHERE e.squad_id = ?`,
    ).bind(squad.id),
    env.DB.prepare("SELECT COALESCE(SUM(points), 0) AS points FROM results WHERE squad_id = ?").bind(squad.id),
  ]);
  return {
    id: squad.id,
    name: squad.name,
    code: squad.leader_id === userId ? squad.code : null,
    leaderId: squad.leader_id,
    points: Number(points?.results[0]?.points ?? 0),
    members: (members?.results ?? []).map((row) => ({ id: String(row.id), name: String(row.name ?? "Unnamed") })),
    entries: (entries?.results ?? []).map((row) => ({ eventId: String(row.event_id), memberIds: JSON.parse(String(row.member_ids)), isOver: row.is_over === 1 })),
  };
}

export const audit = (env: Env, actorId: string, action: string, target: string | null, detail?: unknown) =>
  env.DB.prepare("INSERT INTO audit (actor_id, action, target, detail, at) VALUES (?, ?, ?, ?, ?)").bind(
    actorId,
    action,
    target,
    detail === undefined ? null : JSON.stringify(detail),
    Date.now(),
  );
