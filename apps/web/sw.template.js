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

/** The push itself is empty. The words come from our own server, not through the push service. */
async function announce() {
  const fallback = { title: "Bitotsav", body: "There is a new announcement." };
  let news = fallback;
  try {
    const reply = await (await fetch("/api/now")).json();
    news = reply.data.announcements[0] ?? fallback;
  } catch {
    news = fallback;
  }
  await self.registration.showNotification(news.title, { body: news.body, icon: "/icon-192.png", badge: "/badge.png", tag: `news-${news.id ?? 0}` });
}

self.addEventListener("push", (event) => event.waitUntil(announce()));

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: "window" }).then((windows) => (windows[0] ? windows[0].focus() : self.clients.openWindow("/"))));
});
