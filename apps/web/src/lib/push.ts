import { fromBase64Url, type StartChoice } from "@bitotsav/shared";
import { ApiFailure, api } from "./api.ts";

export type AlertState = "unsupported" | "blocked" | "off" | "on";

const READY_MS = 10_000;
const SYNC_KEY = "alerts-sent";
/** Even when nothing changed, the server hears from the phone now and then, in case it lost it. */
const SYNC_AFTER_MS = 7 * 86_400_000;

const isSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const currentSubscription = async (): Promise<PushSubscription | null> =>
  (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null;

export async function alertState(): Promise<AlertState> {
  if (!isSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return (await currentSubscription()) ? "on" : "off";
}

const readSent = (): { what?: string; at?: number } => {
  try {
    return JSON.parse(localStorage.getItem(SYNC_KEY) ?? "{}") as { what?: string; at?: number };
  } catch {
    return {};
  }
};

async function send(subscription: PushSubscription, userId: string | null, events: StartChoice): Promise<void> {
  const { keys } = subscription.toJSON();
  await api("/push", { method: "POST", body: { endpoint: subscription.endpoint, keys, events } });
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify({ what: `${userId} ${events} ${subscription.endpoint}`, at: Date.now() }));
  } catch {
    // It is sent again next time, which does no harm.
  }
}

/** `ready` never settles when the worker could not be installed, so this gives up. */
const workerReady = (): Promise<ServiceWorkerRegistration> =>
  Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new ApiFailure("not_ready", "The app has not finished loading on this phone. Reload the page and try again.")), READY_MS);
    }),
  ]);

export async function turnAlertsOn(pushKey: string, userId: string | null, events: StartChoice): Promise<AlertState> {
  const answer = await Notification.requestPermission();
  if (answer !== "granted") return answer === "denied" ? "blocked" : "off";
  const registration = await workerReady();
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: fromBase64Url(pushKey) as Uint8Array<ArrayBuffer>,
  });
  try {
    await send(subscription, userId, events);
  } catch (error) {
    // Otherwise this page would say "on" while the server knows nothing.
    await subscription.unsubscribe();
    throw error;
  }
  return "on";
}

export async function turnAlertsOff(): Promise<AlertState> {
  const subscription = await currentSubscription();
  if (subscription) {
    await api("/push", { method: "DELETE", body: { endpoint: subscription.endpoint } });
    await subscription.unsubscribe();
  }
  return "off";
}

/** Tells the server whose phone this is now and which starts it wants. Does nothing when alerts are off. */
export async function syncAlerts(userId: string | null, events: StartChoice): Promise<void> {
  if ((await alertState()) !== "on") return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  const sent = readSent();
  const isKnown = sent.what === `${userId} ${events} ${subscription.endpoint}`;
  if (isKnown && Date.now() - (sent.at ?? 0) < SYNC_AFTER_MS) return;
  await send(subscription, userId, events);
}
