import type { LiveAlert, SquadView } from "@bitotsav/shared";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { isWanted, useStartChoice } from "../lib/alerts.ts";
import { feel } from "../lib/feel.ts";
import { useMe } from "../lib/fest.ts";
import { listenForNews } from "../lib/live.ts";
import { syncAlerts } from "../lib/push.ts";
import { useApi } from "../lib/store.ts";
import { Icon } from "./icons.tsx";
import "../styles/alerts.css";

/** Long enough to read twice. After that the alert is still behind the bell. */
const SHOWN_MS = 60_000;

/** Keeps the server's idea of this phone right after someone signs in or out. */
function useSyncedPhone(userId: string | null | undefined) {
  const [choice] = useStartChoice();
  useEffect(() => {
    if (userId === undefined) return;
    // With no signal this fails quietly. It is tried again when the app next opens.
    syncAlerts(userId, choice).catch(() => undefined);
  }, [userId, choice]);
}

function useEnteredIds(isNeeded: boolean): string[] {
  const { data: me } = useMe();
  const { data: squad } = useApi<SquadView | null>(isNeeded && me ? "/squad" : null);
  return (squad?.entries ?? []).filter((entry) => me && entry.memberIds.includes(me.id)).map((entry) => entry.eventId);
}

/** Shows an alert on the open page the moment it is sent, whether or not the phone allows alerts. */
export function LiveAlerts() {
  const { data: me } = useMe();
  const [choice] = useStartChoice();
  const enteredIds = useEnteredIds(choice === "mine");
  const [alert, setAlert] = useState<LiveAlert | null>(null);
  useSyncedPhone(me === undefined ? undefined : (me?.id ?? null));
  useEffect(() => {
    const news = listenForNews(setAlert);
    return news.close;
  }, []);
  useEffect(() => {
    if (!alert) return undefined;
    const timer = setTimeout(() => setAlert(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [alert]);
  const close = () => setAlert(null);
  const shown = alert && isWanted(alert, choice, enteredIds) ? alert : null;
  const shownId = shown?.id;
  useEffect(() => {
    if (shownId !== undefined) feel("news");
  }, [shownId]);
  return (
    // Always on the page, because a screen reader only announces changes inside a region it already knows.
    <div className="toasts no-print" role="status">
      {shown && (
        <div className="toast on-haldi" key={shown.id}>
          <Icon name="bell" />
          <div>
            <p className="toast-title">{shown.title}</p>
            {shown.body && <p>{shown.body}</p>}
            {shown.url && (
              <p>
                <Link to={shown.url} onClick={close}>
                  {shown.kind === "start" ? "See what’s on" : "Open"}
                </Link>
              </p>
            )}
          </div>
          <button type="button" className="toast-close" onClick={close}>
            <Icon name="close" />
            <span className="sr-only">Dismiss alert</span>
          </button>
        </div>
      )}
    </div>
  );
}
