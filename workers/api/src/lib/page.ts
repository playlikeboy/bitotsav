import type { FestEvent } from "@bitotsav/shared";
import type { AppContext } from "../env.ts";
import { findEvent, listEvents } from "./rows.ts";
import { getSettings } from "./settings.ts";

interface PageMeta {
  title: string;
  description: string;
  status?: 200 | 404;
  isPrivate?: boolean;
  jsonLd?: unknown;
}

const HOME: PageMeta = {
  title: "Bitotsav, the BIT Mesra cultural fest",
  description: "Events, a campus map, night passes and games for Bitotsav, the student cultural fest at BIT Mesra, Ranchi.",
};

const PAGES: Record<string, PageMeta> = {
  "/": HOME,
  "/events": { title: "Events at Bitotsav", description: "Every Bitotsav event by day, with rules, venues and team sizes." },
  "/map": {
    title: "Bitotsav campus map",
    description: "Find stages, food, ATMs and hostels at BIT Mesra, with step by step walking directions. Works without a signal.",
  },
  "/play": { title: "Play at Bitotsav", description: "Three games for the fest: Dhol battle, Where in BIT, and the stamp trail." },
  "/play/where": { title: "Where in BIT?", description: "Five clues a day. Drop a pin on the campus map for each one." },
  "/play/dhol": { title: "Dhol battle", description: "A tug of war played with drums, live, with everyone at the fest." },
  "/wall": { title: "The wall", description: "Everyone at the fest adds one creature to a shared Khovar mural." },
  "/alerts": { title: "Alerts from Bitotsav", description: "Fest news and events that are about to start, newest first." },
  "/leaderboard": { title: "Bitotsav leaderboard", description: "Squad standings, event results and the best players in every game." },
  "/brand": { title: "Bitotsav 2027 logo and theme", description: "The logo, colours, posters and rules for Jungle ki Aag, the Bitotsav 2027 theme." },
  "/privacy": { title: "Privacy at Bitotsav", description: "What we store, why, who sees it and when it is deleted." },
  "/pass": { title: "Night pass", description: "Your Bitotsav night pass.", isPrivate: true },
  "/play/stamps": { title: "Stamp trail", description: "Find the codes around campus.", isPrivate: true },
  "/squad": { title: "Your squad", description: "Your Bitotsav squad.", isPrivate: true },
  "/me": { title: "Your details", description: "Your Bitotsav account.", isPrivate: true },
  "/login": { title: "Sign in", description: "Sign in to Bitotsav.", isPrivate: true },
  "/crew": { title: "Gate", description: "Crew only.", isPrivate: true },
  "/admin": { title: "Admin", description: "Admins only.", isPrivate: true },
  "/stage": { title: "Big screen", description: "For the projector.", isPrivate: true },
};

const NOT_FOUND: PageMeta = { title: "Page not found", description: "This page does not exist.", status: 404, isPrivate: true };
const DAY_MS = 86_400_000;

async function homeMeta(c: AppContext): Promise<PageMeta> {
  const { startDate, days, editionName } = await getSettings(c.env);
  // Search engines need real dates, so there is no event markup until they are announced.
  if (!startDate) return HOME;
  return {
    ...HOME,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Festival",
      name: editionName,
      startDate,
      endDate: new Date(Date.parse(startDate) + (days - 1) * DAY_MS).toISOString().slice(0, 10),
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location: { "@type": "Place", name: "BIT Mesra", address: "Mesra, Ranchi, Jharkhand 835215, India" },
      url: c.env.ORIGIN,
    },
  };
}

const eventMeta = (event: FestEvent): PageMeta => ({ title: `${event.name} at Bitotsav`, description: event.about });

async function describe(c: AppContext, path: string): Promise<PageMeta> {
  if (path === "/") return homeMeta(c);
  const page = Object.hasOwn(PAGES, path) ? PAGES[path] : undefined;
  if (page) return page;
  if (path.startsWith("/s/")) return { title: "Bitotsav stamp", description: "Collect this stamp.", isPrivate: true };
  const eventId = path.match(/^\/events\/([\w-]{1,64})$/)?.[1];
  const event = eventId ? await findEvent(c.env, eventId) : null;
  return event ? eventMeta(event) : NOT_FOUND;
}

/** Serves the app shell with the right title, preview card and status for each URL. */
export async function renderPage(c: AppContext): Promise<Response> {
  const path = c.req.path.replace(/(.)\/+$/, "$1");
  const meta = await describe(c, path);
  const shell = await c.env.ASSETS.fetch(new URL("/index.html", c.req.url));
  const canonical = `${c.env.ORIGIN}${path}`;
  const setContent = (value: string) => ({ element: (el: Element) => void el.setAttribute("content", value) });
  const response = new HTMLRewriter()
    .on("title", { element: (el) => void el.setInnerContent(meta.title) })
    .on('meta[name="description"], meta[property="og:description"]', setContent(meta.description))
    .on('meta[property="og:title"]', setContent(meta.title))
    .on('meta[property="og:url"]', setContent(canonical))
    .on('meta[property="og:image"]', setContent(`${c.env.ORIGIN}/og.png`))
    .on('link[rel="canonical"]', { element: (el) => void el.setAttribute("href", canonical) })
    .on("head", {
      element(el) {
        if (meta.isPrivate) el.append('<meta name="robots" content="noindex">', { html: true });
        if (meta.jsonLd) el.append(`<script type="application/ld+json">${JSON.stringify(meta.jsonLd).replaceAll("<", "\\u003c")}</script>`, { html: true });
      },
    })
    .transform(shell);
  return new Response(response.body, {
    status: meta.status ?? 200,
    // Without no-transform, Cloudflare adds its analytics script to the page. We promise no tracking.
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache, no-transform" },
  });
}

export async function renderSitemap(c: AppContext): Promise<Response> {
  const events = await listEvents(c.env);
  const pages = Object.entries(PAGES).filter(([, meta]) => !meta.isPrivate);
  const paths = [...pages.map(([path]) => path), ...events.map((event) => `/events/${event.id}`)];
  const urls = paths.map((path) => `<url><loc>${c.env.ORIGIN}${path}</loc></url>`).join("");
  return c.body(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, 200, {
    "Content-Type": "application/xml",
  });
}
