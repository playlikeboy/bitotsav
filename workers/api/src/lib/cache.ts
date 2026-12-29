import type { AppContext } from "../env.ts";

/*
 * A live update makes every open phone ask for the same page within seconds. Each Worker
 * instance keeps the answer briefly, so a crowd costs a handful of database reads.
 */
const SHORT_MS = 2000;
const kept = new Map<string, { value: unknown; until: number }>();

/** Only for replies that are the same for everyone. `Cache-Control: no-cache` skips the kept copy. */
export async function cached<T>(c: AppContext, key: string, load: () => Promise<T>, forMs = SHORT_MS): Promise<T> {
  const hit = kept.get(key);
  if (hit && hit.until > Date.now() && c.req.header("Cache-Control") !== "no-cache") return hit.value as T;
  const value = await load();
  kept.set(key, { value, until: Date.now() + forMs });
  return value;
}

/** Everything, or only the replies whose key starts with this. */
export function forgetCached(prefix = ""): void {
  for (const key of kept.keys()) if (key.startsWith(prefix)) kept.delete(key);
}
