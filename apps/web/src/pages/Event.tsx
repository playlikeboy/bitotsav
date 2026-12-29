import type { FestEvent, SquadView } from "@bitotsav/shared";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { SaveButton, StatusTag } from "../components/EventRow.tsx";
import { Failure, Loading, Notice, Page } from "../components/parts.tsx";
import { api } from "../lib/api.ts";
import { dayLabel, teamSize, timeRange, useEvents, useMe, useNow, useSquad } from "../lib/fest.ts";
import { setData, useAction } from "../lib/store.ts";
import "../styles/events.css";
import NotFound from "./NotFound.tsx";

function LineUp({ event, squad }: { event: FestEvent; squad: SquadView }) {
  const entry = squad.entries.find((candidate) => candidate.eventId === event.id);
  // Null until the leader touches a name, so a squad that changes meanwhile updates the list without losing their picks.
  const [picked, setPicked] = useState<readonly string[] | null>(null);
  const suggested = entry?.memberIds ?? (event.teamMax === 1 ? [squad.leaderId] : []);
  const playing = (picked ?? suggested).filter((id) => squad.members.some((member) => member.id === id));
  const [clashes, setClashes] = useState<readonly string[]>([]);
  const enter = useAction(async () => {
    const reply = await api<{ squad: SquadView; clashes: string[] }>(`/squad/events/${event.id}`, { method: "PUT", body: { memberIds: playing } });
    setData("/squad", reply.squad);
    setPicked(null);
    setClashes(reply.clashes);
  });
  const leave = useAction(async () => {
    setData("/squad", await api<SquadView>(`/squad/events/${event.id}`, { method: "DELETE" }));
    setPicked(null);
    setClashes([]);
  });
  const toggle = (id: string) => setPicked(playing.includes(id) ? playing.filter((other) => other !== id) : [...playing, id]);
  const isRightSize = playing.length >= event.teamMin && playing.length <= event.teamMax;
  const isUnchanged = entry && entry.memberIds.length === playing.length && entry.memberIds.every((id) => playing.includes(id));

  return (
    <>
      <fieldset className="field fieldset">
        <legend>Who is playing? {teamSize(event)}.</legend>
        {squad.members.map((member) => (
          <label key={member.id} className="check">
            <input type="checkbox" checked={playing.includes(member.id)} onChange={() => toggle(member.id)} />
            {member.name}
          </label>
        ))}
      </fieldset>
      {squad.members.length < event.teamMin && (
        <p>
          {squad.name} needs more people for this one. <Link to="/squad">Invite them</Link>
        </p>
      )}
      <button type="button" className="btn" disabled={!isRightSize || isUnchanged || enter.isBusy} aria-busy={enter.isBusy} onClick={() => void enter.run()}>
        {entry ? "Save the line-up" : "Enter this event"}
      </button>
      {entry && (
        <button type="button" className="link" disabled={leave.isBusy} onClick={() => void leave.run()}>
          Pull out of this event
        </button>
      )}
      {entry && isUnchanged && <p role="status">{squad.name} is in.</p>}
      {clashes.length > 0 && <Notice tone="bad">Someone in this line-up is also in {clashes.join(" and ")} at the same time.</Notice>}
      <Failure error={enter.error ?? leave.error} />
    </>
  );
}

function Enter({ event }: { event: FestEvent }) {
  const { data: me } = useMe();
  const { data: squad } = useSquad();
  const isClosed = event.status === "done" || event.status === "cancelled";
  const next = encodeURIComponent(`/events/${event.id}`);

  const body = () => {
    if (isClosed) return <p>Registration for this event is over.</p>;
    if (!me) {
      return (
        <>
          <p>Squads enter events. Sign in to start one, or to join a friend’s.</p>
          <Link to={`/login?next=${next}`} className="btn">
            Sign in to enter
          </Link>
        </>
      );
    }
    if (squad === undefined) return <Loading />;
    if (!squad) {
      return (
        <>
          <p>You need a squad first, even to play alone.</p>
          <Link to={`/squad?next=${next}`} className="btn">
            Start or join a squad
          </Link>
        </>
      );
    }
    if (squad.leaderId !== me.id) {
      const isIn = squad.entries.some((entry) => entry.eventId === event.id);
      return <p>{isIn ? `${squad.name} is in this event.` : `Ask your squad leader to enter ${squad.name}.`}</p>;
    }
    return <LineUp event={event} squad={squad} />;
  };

  return (
    <section className="enter on-haldi" aria-label="Enter this event">
      <h2>Take part</h2>
      {body()}
    </section>
  );
}

const Bullets = ({ title, items }: { title: string; items: readonly string[] }) =>
  items.length ? (
    <section className="stack">
      <h2>{title}</h2>
      <ul className="bullets">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  ) : null;

export default function EventPage() {
  const { id } = useParams();
  const { data: events, error, reload } = useEvents();
  const { data: now } = useNow();
  if (!events) return <div className="page">{error ? <Failure error={error} onRetry={reload} /> : <Loading what="Loading the event" />}</div>;
  const event = events.find((candidate) => candidate.id === id);
  if (!event) return <NotFound />;

  return (
    <Page title={event.name} tab={`${event.name} at Bitotsav`} lede={event.about}>
      <div className="event-layout">
        <div className="stack-l">
          {event.notice && <Notice tone="haldi">{event.notice}</Notice>}
          <div className="row">
            <StatusTag status={event.status} />
            <SaveButton event={event} isNamed />
          </div>
          <dl className="rows event-facts">
            <div>
              <dt>When</dt>
              <dd>
                {dayLabel(event.day, now?.settings.startDate)}, {timeRange(event)}
              </dd>
            </div>
            <div>
              <dt>Where</dt>
              <dd>
                {event.venue}
                {event.placeId && (
                  <>
                    {" "}
                    <Link to={`/map?place=${event.placeId}`} className="nowrap">
                      Show on map
                    </Link>{" "}
                    <Link to={`/map?place=${event.placeId}&from=me`} className="nowrap">
                      Walk there
                    </Link>
                  </>
                )}
              </dd>
            </div>
            <div>
              <dt>Team</dt>
              <dd>{teamSize(event)}</dd>
            </div>
            <div>
              <dt>Points</dt>
              <dd>{event.points ? `${event.points[0]} for first, ${event.points[1]} for second, ${event.points[2]} for third` : "Set by the prize"}</dd>
            </div>
            <div>
              <dt>Run by</dt>
              <dd>{event.organizer}</dd>
            </div>
          </dl>
          <Enter event={event} />
        </div>
        <div className="stack-l">
          {event.description && event.description !== event.about && <p>{event.description}</p>}
          <Bullets title="Rules" items={event.rules} />
          <Bullets title="How it is judged" items={event.judging} />
        </div>
      </div>
    </Page>
  );
}
