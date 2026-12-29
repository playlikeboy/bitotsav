// Built by vite.config.ts, which fills in the version and the file list.
const CACHE = "bitotsav-__VERSION__";
const FILES = __FILES__;
const PAGE_TIMEOUT_MS = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(["/", ...FILES]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/** Pages come from the network when it answers in time, else from the saved shell. */
async function page(request) {
  const shell = () => caches.match("/", { cacheName: CACHE });
  try {
    return await fetch(request, { signal: AbortSignal.timeout(PAGE_TIMEOUT_MS) });
  } catch {
    return (await shell()) ?? Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") {
    event.respondWith(page(request));
    return;
  }
  event.respondWith(caches.match(request, { cacheName: CACHE }).then((saved) => saved ?? fetch(request)));
});

const SOMETHING_NEW = { id: 0, title: "Bitotsav", body: "There is a new alert.", url: "/alerts" };

/** The words travel sealed, and only this browser can open them. An empty push means we fetch them. */
async function readAlert(data) {
  try {
    if (data) return data.json();
    const reply = await (await fetch("/api/alerts", { signal: AbortSignal.timeout(PAGE_TIMEOUT_MS) })).json();
    return reply.data[0] ?? SOMETHING_NEW;
  } catch {
    return SOMETHING_NEW;
  }
}

async function showAlert(data) {
  const { id, title, body, url } = await readAlert(data);
  await self.registration.showNotification(title, {
    body,
    icon: "/icon-192.png",
    badge: "/badge.png",
    // The same alert arriving twice replaces itself. Different alerts stack up.
    tag: `alert-${id}`,
    data: { url: url ?? "/alerts" },
  });
}

self.addEventListener("push", (event) => event.waitUntil(showAlert(event.data)));

/** Only ever a page on this site, whatever the message says. */
function pageOf(url) {
  const target = new URL(url ?? "/alerts", self.location.origin);
  return target.origin === self.location.origin ? target.href : `${self.location.origin}/alerts`;
}

/** Someone at the gate, at the big screen, in a battle or on a walk must not lose their page. */
function isBusyPage(client) {
  const { pathname, searchParams } = new URL(client.url);
  return /^\/(crew|stage|play\/dhol)\b/.test(pathname) || (pathname === "/map" && searchParams.has("from"));
}

async function openPage(url) {
  const windows = await self.clients.matchAll({ type: "window" });
  const free = windows.find((window) => !isBusyPage(window));
  if (!free) return self.clients.openWindow(url);
  await free.focus();
  return free.navigate(url);
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openPage(pageOf(event.notification.data?.url)));
});

/** Browsers sometimes replace a phone's address. Without this, alerts would stop with no warning. */
async function renew({ oldSubscription, newSubscription }) {
  const options = oldSubscription?.options;
  const subscription = newSubscription ?? (options && (await self.registration.pushManager.subscribe(options)));
  if (!subscription) return;
  const { endpoint, keys } = subscription.toJSON();
  await fetch("/api/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint, keys, replaces: oldSubscription?.endpoint }),
  });
}

self.addEventListener("pushsubscriptionchange", (event) => event.waitUntil(renew(event)));
