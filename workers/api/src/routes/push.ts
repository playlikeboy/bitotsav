import { type PushSubscriptionInput, pushOffSchema, pushSchema } from "@bitotsav/shared";
import { Hono } from "hono";
import type { AppContext, AppEnv, Env, UserRow } from "../env.ts";
import { ApiError, ok, readBody } from "../lib/http.ts";
import { addPhone, findPhone, hasRoomForSignedOut, updatePhone } from "../lib/phones.ts";
import { isPushEndpoint, pushSender } from "../lib/push.ts";
import { currentUser } from "../lib/session.ts";

const WELCOME = { id: 0, title: "Alerts are on", body: "News and event starts will show up here.", url: "/alerts" };
const WELCOME_KEEP_SECONDS = 300;

/** Alerts work without an account, so signed-out phones are counted by their network. */
async function limitPhones(c: AppContext, user: UserRow | null): Promise<void> {
  const { success } = user ? await c.env.RL_USER.limit({ key: user.id }) : await c.env.RL_IP.limit({ key: `push:${c.req.header("CF-Connecting-IP")}` });
  if (!success) throw new ApiError(429, "slow_down", "Too many changes at once. Wait a minute.");
}

/** A made-up address or key fails here, so only phones that can be reached are ever stored. */
async function welcome(env: Env, { endpoint, keys }: PushSubscriptionInput): Promise<void> {
  const delivery = await pushSender(env)({ endpoint, ...keys }, WELCOME, WELCOME_KEEP_SECONDS).catch(() => "failed");
  if (delivery !== "sent") throw new ApiError(422, "push_refused", "Your browser's push service did not accept this phone. Try again.");
}

export const pushRoutes = new Hono<AppEnv>()
  .post("/", async (c) => {
    const user = await currentUser(c);
    await limitPhones(c, user);
    const input = await readBody(c, pushSchema);
    if (!isPushEndpoint(input.endpoint)) throw new ApiError(422, "bad_endpoint", "This browser's push service is not supported.");
    const userId = user?.id ?? null;
    const known = await findPhone(c.env, input);
    const isNewSignedOut = !user && (!known || known.userId !== null);
    if (isNewSignedOut && !(await hasRoomForSignedOut(c.env))) throw new ApiError(503, "alerts_full", "Too many phones have alerts on. Sign in to turn them on here.");
    const isProven = known?.endpoint === input.endpoint && known.p256dh === input.keys.p256dh && known.auth === input.keys.auth;
    if (!isProven) await welcome(c.env, input);
    if (known) {
      await updatePhone(c.env, known.id, userId, input);
      return ok(c, { subscribed: true });
    }
    await addPhone(c.env, userId, input);
    return ok(c, { subscribed: true }, 201);
  })
  .delete("/", async (c) => {
    await limitPhones(c, await currentUser(c));
    const { endpoint } = await readBody(c, pushOffSchema);
    await c.env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").bind(endpoint).run();
    return ok(c, { subscribed: false });
  });
