import type { FestEvent } from "@bitotsav/shared";
import { useParams } from "react-router";
import { StatusTag } from "../components/EventRow.tsx";
import { AlsoOn } from "../components/gig/AlsoOn.tsx";
import { Gig } from "../components/gig/Gig.tsx";
import { Podium } from "../components/gig/Podium.tsx";
import { Stub } from "../components/gig/Stub.tsx";
import { Failure, Loading, Notice, useTitle } from "../components/parts.tsx";
import { TakePart } from "../components/TakePart.tsx";
import { feelCheer } from "../lib/feel.ts";
import { useEvents, useNow } from "../lib/fest.ts";
import "../styles/events.css";
import "../styles/gig.css";
import NotFound from "./NotFound.tsx";

function SetList({ rules }: { rules: readonly string[] }) {
  if (!rules.length) return null;
  return (
    <section className="setlist on-paper">
      <h2>Rules</h2>
      <ul>
        {rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
    </section>
  );
}

function Judging({ points }: { points: readonly string[] }) {
  if (!points.length) return null;
  return (
    <section className="stack">
      <h2>How it is judged</h2>
      <ul className="bullets">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </section>
  );
}

function Show({ event, events }: { event: FestEvent; events: readonly FestEvent[] }) {
  const { data: now } = useNow();
  useTitle(`${event.name} at Bitotsav`);
  const startDate = now?.settings.startDate;

  return (
    <article className="on-deep">
      <Gig event={event} onCheer={feelCheer}>
        <StatusTag status={event.status} />
      </Gig>
      <div className="page gig-page">
        {event.notice && <Notice tone="haldi">{event.notice}</Notice>}
        <div className="gig-side">
          <Stub event={event} startDate={startDate} />
          <TakePart event={event} />
        </div>
        <div className="gig-main">
          {event.description && event.description !== event.about && <p className="large">{event.description}</p>}
          {event.points && <Podium event={event} points={event.points} />}
          <SetList rules={event.rules} />
          <Judging points={event.judging} />
        </div>
      </div>
      <AlsoOn event={event} events={events} startDate={startDate} />
    </article>
  );
}

export default function EventPage() {
  const { id } = useParams();
  const { data: events, error, reload } = useEvents();
  if (!events)
    return (
      <div className="on-deep">
        <div className="page">{error ? <Failure error={error} onRetry={reload} /> : <Loading what="Loading the event" />}</div>
      </div>
    );
  const event = events.find((candidate) => candidate.id === id);
  // Links on this page lead to other events, and nothing that was picked or typed here may follow along.
  return event ? <Show key={event.id} event={event} events={events} /> : <NotFound />;
}
