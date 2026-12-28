import { fromBase64Url } from "@bitotsav/shared";
import { api } from "./api.ts";

export type AlertState = "unsupported" | "blocked" | "off" | "on";

const isSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export async function alertState(): Promise<AlertState> {
  if (!isSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ? "on" : "off";
}

export async function turnAlertsOn(pushKey: string): Promise<AlertState> {
  if ((await Notification.requestPermission()) !== "granted") return "blocked";
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: fromBase64Url(pushKey) as Uint8Array<ArrayBuffer>,
  });
  await api("/push", { method: "POST", body: { endpoint: subscription.endpoint } });
  return "on";
}

export async function turnAlertsOff(): Promise<AlertState> {
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    await api("/push", { method: "DELETE", body: { endpoint: subscription.endpoint } });
    await subscription.unsubscribe();
  }
  return "off";
}
