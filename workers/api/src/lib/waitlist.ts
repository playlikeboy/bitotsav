import type { FestSettings } from "@bitotsav/shared";
import type { Env } from "../env.ts";

export const ACTIVE_VISITORS = "SELECT COUNT(*) FROM passes p JOIN users u ON u.id = p.user_id WHERE u.is_bit = 0 AND p.status = 'active'";

/** Gives free visitor places to whoever has waited longest. Run it whenever a place opens. */
export async function promoteWaitlist(env: Env, settings: FestSettings): Promise<number> {
  const { meta } = await env.DB.prepare(
    `UPDATE passes SET status = 'active' WHERE id IN (
       SELECT p.id FROM passes p JOIN users u ON u.id = p.user_id
       WHERE p.status = 'waitlist' AND u.is_bit = 0
       ORDER BY p.created_at, p.id LIMIT MAX(0, ?1 - (${ACTIVE_VISITORS})))`,
  )
    .bind(settings.visitorCap)
    .run();
  return meta.changes;
}
