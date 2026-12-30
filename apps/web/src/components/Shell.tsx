import { useEffect, useRef, useSyncExternalStore } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from "react-router";
import { Logo } from "../art/Logo.tsx";
import { Walker } from "../art/Walker.tsx";
import { useHasUnread } from "../lib/alerts.ts";
import { feel, startFeeling } from "../lib/feel.ts";
import { useMe, useNow } from "../lib/fest.ts";
import { setSoundOn, useSoundOn } from "../lib/sound.ts";
import { type Theme, useTheme } from "../lib/theme.ts";
import { Icon, type IconName } from "./icons.tsx";
import { LiveAlerts } from "./LiveAlerts.tsx";
import { Choices } from "./parts.tsx";

const TABS: readonly { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "Home", icon: "home" },
  { to: "/events", label: "Events", icon: "events" },
  { to: "/map", label: "Map", icon: "map" },
  { to: "/play", label: "Play", icon: "play" },
  { to: "/pass", label: "Pass", icon: "pass" },
];

const watchOnline = (listener: () => void) => {
  addEventListener("online", listener);
  addEventListener("offline", listener);
  return () => {
    removeEventListener("online", listener);
    removeEventListener("offline", listener);
  };
};
const useIsOnline = () => useSyncExternalStore(watchOnline, () => navigator.onLine);

function Bell() {
  const hasUnread = useHasUnread();
  return (
    <NavLink to="/alerts" className="top-bell">
      <Icon name="bell" />
      {hasUnread && <span className="top-dot" />}
      <span className="sr-only">{hasUnread ? "Alerts, something new" : "Alerts"}</span>
    </NavLink>
  );
}

/** Sound and vibration for the whole site. */
function SoundSwitch() {
  const isOn = useSoundOn();
  const flip = () => {
    setSoundOn(!isOn);
    feel("on");
  };
  return (
    <button type="button" className="top-bell" aria-pressed={isOn} data-quiet onClick={flip}>
      <Icon name={isOn ? "voice" : "hush"} />
      <span className="sr-only">Sound and vibration</span>
    </button>
  );
}

function Header() {
  const { data: me } = useMe();
  const { pathname } = useLocation();
  // The home page opens with the logo on a painted wall, and this bar lies on that wall.
  const isHome = pathname === "/";
  // An event is a stage in the dark, and the bar is a part of it.
  const isEvent = pathname.startsWith("/events/");
  return (
    <header className={`top ${isHome ? "on-palash" : ""} ${isEvent ? "on-deep" : ""}`}>
      {!isHome && (
        <Link to="/" className="top-home">
          <Logo />
          <span className="sr-only">Bitotsav home</span>
        </Link>
      )}
      <nav aria-label="Main">
        {TABS.slice(1).map((tab) => (
          <NavLink key={tab.to} to={tab.to}>
            {tab.label}
          </NavLink>
        ))}
        <NavLink to="/leaderboard">Leaderboard</NavLink>
      </nav>
      <SoundSwitch />
      <Bell />
      <NavLink to={me ? "/me" : "/login"} className="top-me">
        <span>{me ? (me.name?.split(" ")[0] ?? "Your account") : "Sign in"}</span>
      </NavLink>
    </header>
  );
}

const THEME_LABELS: readonly { value: Theme; label: string }[] = [
  { value: "phone", label: "Same as phone" },
  { value: "day", label: "Day" },
  { value: "night", label: "Night" },
];

function Footer() {
  const [theme, setTheme] = useTheme();
  const { data: now } = useNow();
  const { data: me } = useMe();
  return (
    <footer className="foot on-deep">
      <div className="foot-in">
        <div>
          <Logo hasYear isCombed />
          <p>The cultural fest of Birla Institute of Technology, Mesra, Ranchi. Built and run by students.</p>
        </div>
        <ul>
          <li>
            <Link to="/squad">Your squad</Link>
          </li>
          <li>
            <Link to="/alerts">Alerts</Link>
          </li>
          <li>
            <Link to="/wall">The wall</Link>
          </li>
          <li>
            <Link to="/leaderboard">Leaderboard</Link>
          </li>
          <li>
            <Link to="/brand">Logo and theme</Link>
          </li>
          <li>
            <Link to="/privacy">Privacy</Link>
          </li>
          {now?.settings.helpEmail && (
            <li>
              <a href={`mailto:${now.settings.helpEmail}`}>Email the help desk</a>
            </li>
          )}
          {me && me.role !== "attendee" && (
            <li>
              <Link to="/crew">Gate</Link>
            </li>
          )}
          {me?.role === "admin" && (
            <li>
              <Link to="/admin">Admin</Link>
            </li>
          )}
        </ul>
        <Choices label="Colours" options={THEME_LABELS} value={theme} onChange={setTheme} />
        <p className="small">
          Drawings follow Khovar, the comb-cut wall painting of Hazaribagh. Map data ©{" "}
          <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">
            OpenStreetMap contributors
          </a>
          .
        </p>
        <div className="credit">
          <Walker seed="credit" species="tortoise" />
          <p>
            Website by{" "}
            <a href="https://www.linkedin.com/in/sh20raj/" target="_blank" rel="noopener noreferrer">
              Shaswat
            </a>{" "}
            <svg viewBox="0 0 24 22" className="heart" role="img" aria-label="with love">
              <path d="M12 21C5 15 1.5 11 1.5 6.8A5.3 5.3 0 0 1 12 5a5.3 5.3 0 0 1 10.5 1.8C22.5 11 19 15 12 21Z" />
            </svg>
          </p>
        </div>
      </div>
    </footer>
  );
}

/** Moves focus to the new page so screen readers announce it. The first load is left alone. */
function useFocusOnNavigate() {
  const main = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current !== pathname) main.current?.focus({ preventScroll: true });
    previous.current = pathname;
  }, [pathname]);
  return main;
}

export function Shell() {
  const main = useFocusOnNavigate();
  const isOnline = useIsOnline();
  useEffect(startFeeling, []);
  return (
    <div className="with-tabs">
      <a href="#main" className="btn skip">
        Skip to content
      </a>
      {!isOnline && (
        <p className="offline on-deep" role="status">
          No signal. The schedule, map and your pass still work.
        </p>
      )}
      <Header />
      <LiveAlerts />
      <main id="main" ref={main} tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
      <nav className="tabs" aria-label="Sections">
        {TABS.map((tab) => (
          <NavLink key={tab.to} to={tab.to} end={tab.to === "/"}>
            <Icon name={tab.icon} />
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <ScrollRestoration />
    </div>
  );
}
