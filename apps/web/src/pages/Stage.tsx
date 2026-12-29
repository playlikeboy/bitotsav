import type { FestEvent } from "@bitotsav/shared";
import { useEffect } from "react";
import { Logo } from "../art/Logo.tsx";
import { DholField, dholCall } from "../components/DholField.tsx";
import { BattleNews } from "../components/Drummers.tsx";
import { useTitle } from "../components/parts.tsx";
import { QrCode } from "../components/QrCode.tsx";
import type { SquadStandings } from "../components/SquadBoard.tsx";
import { serverNow } from "../lib/clock.ts";
import { useCountdown, useDhol } from "../lib/dhol.ts";
import { dayLabel, eventWindow, niceTime, useEvents, useNow } from "../lib/fest.ts";
import { listenForNews } from "../lib/live.ts";
import { useApi } from "../lib/store.ts";
import "../styles/stage.css";

const NEXT_COUNT = 4;
const TOP_COUNT = 5;

function upNext(events: readonly FestEvent[], startDate: string | null | undefined): readonly FestEvent[] {
  const open = events.filter((event) => event.status !== "done" && event.status !== "cancelled");
  return open.filter((event) => (eventWindow(event, startDate)?.[1] ?? Number.POSITIVE_INFINITY) > serverNow()).slice(0, NEXT_COUNT);
}

/** For the projector beside the stage: the live drum battle, and what is on next. */
export default function Stage() {
  useTitle("Big screen | Bitotsav");
  const { state, top, skew } = useDhol("watch");
  const left = useCountdown(state, skew);
  const { data: now } = useNow();
  const { data: events } = useEvents();
  const { data: board } = useApi<SquadStandings>("/leaderboard");
  useEffect(() => listenForNews().close, []);
  const news = now?.announcements[0];
  const startDate = now?.settings.startDate;

  return (
    <div className="stage">
      <h1 className="sr-only">Bitotsav big screen</h1>
      <DholField state={state} top={top}>
        <p className="dhol-call">{dholCall(state, left)}</p>
        <BattleNews state={state} top={top} />
      </DholField>
      <aside className="stage-side on-deep">
        <Logo hasYear isCombed />
        {news && (
          <section>
            <h2>{news.title}</h2>
            <p>{news.body}</p>
          </section>
        )}
        <section>
          <h2>Up next</h2>
          <ul className="rows">
            {upNext(events ?? [], startDate).map((event) => (
              <li key={event.id}>
                <strong>{event.name}</strong>
                <br />
                {dayLabel(event.day, startDate)}, {niceTime(event.startsAt)}, {event.venue}
              </li>
            ))}
          </ul>
        </section>
        {board && board.squads.length > 0 && (
          <section>
            <h2>Top squads</h2>
            <ul className="rows">
              {board.squads.slice(0, TOP_COUNT).map((squad) => (
                <li key={squad.id} className="spread">
                  <span>{squad.name}</span>
                  <strong>{squad.points}</strong>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="stage-join">
          <QrCode text={`${location.origin}/play/dhol`} label="Code that opens the Dhol battle" />
          <p>Scan to drum. Whoever drums faster takes the screen.</p>
        </section>
      </aside>
    </div>
  );
}
