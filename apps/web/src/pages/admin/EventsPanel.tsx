import { EVENT_STATUSES, type EventStatus, type FestEvent, PLACES } from "@bitotsav/shared";
import { type FormEvent, useState } from "react";
import { StatusTag } from "../../components/EventRow.tsx";
import { Failure, Field, Loading, Notice } from "../../components/parts.tsx";
import { api } from "../../lib/api.ts";
import { timeRange, useEvents } from "../../lib/fest.ts";
import { refresh, useAction, useApi } from "../../lib/store.ts";

interface EntryRow {
  squadId: string;
  squad: string;
  leader: string | null;
  phone: string | null;
  college: string | null;
  players: string | null;
}

const STATUS_LABELS: Record<EventStatus, string> = { scheduled: "As planned", live: "On now", delayed: "Delayed", done: "Finished", cancelled: "Cancelled" };
const PLACE_NAMES = ["First", "Second", "Third"] as const;

function EditForm({ event }: { event: FestEvent }) {
  const [isSaved, setIsSaved] = useState(false);
  const save = useAction(async (form: FormData) => {
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const body = {
      status: text("status"),
      day: Number(text("day")),
      startsAt: text("startsAt"),
      endsAt: text("endsAt"),
      venue: text("venue"),
      placeId: text("placeId") || null,
      notice: text("notice") || null,
    };
    await api(`/admin/events/${event.id}`, { method: "PATCH", body });
    await refresh("/events");
    setIsSaved(true);
  });
  const submit = (submitted: FormEvent<HTMLFormElement>) => {
    submitted.preventDefault();
    void save.run(new FormData(submitted.currentTarget));
  };
  return (
    <form className="admin-form admin-form-two" onSubmit={submit} onChange={() => setIsSaved(false)}>
      <div className="field">
        <label htmlFor="status">Status</label>
        <select id="status" name="status" defaultValue={event.status}>
          {EVENT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </div>
      <Field label="Day" name="day" type="number" min={0} max={7} required defaultValue={event.day} />
      <Field label="Starts" name="startsAt" type="time" required defaultValue={event.startsAt} />
      <Field label="Ends" name="endsAt" type="time" required defaultValue={event.endsAt} />
      <Field label="Venue" name="venue" required maxLength={80} defaultValue={event.venue} />
      <div className="field">
        <label htmlFor="placeId">Pin on the map</label>
        <select id="placeId" name="placeId" defaultValue={event.placeId ?? ""}>
          <option value="">No pin</option>
          {PLACES.map((place) => (
            <option key={place.id} value={place.id}>
              {place.name}
            </option>
          ))}
        </select>
      </div>
      <div className="full">
        <Field label="Note shown on the event" name="notice" maxLength={200} defaultValue={event.notice ?? ""} placeholder="Moved indoors because of rain" />
      </div>
      <div className="full stack">
        <Failure error={save.error} />
        {isSaved && <Notice tone="good">Saved. Phones update in a few seconds.</Notice>}
        <div>
          <button type="submit" className="btn" disabled={save.isBusy} aria-busy={save.isBusy}>
            Save event
          </button>
        </div>
      </div>
    </form>
  );
}

function Results({ event, entries }: { event: FestEvent; entries: readonly EntryRow[] }) {
  const [winners, setWinners] = useState<readonly string[]>(["", "", ""]);
  const [isSaved, setIsSaved] = useState(false);
  const save = useAction(async () => {
    const places = winners.flatMap((squadId, index) => (squadId ? [{ position: index + 1, squadId }] : []));
    await api(`/admin/events/${event.id}/results`, { method: "PUT", body: { places } });
    await refresh("/events");
    setIsSaved(true);
  });
  const choose = (index: number, squadId: string) => {
    setIsSaved(false);
    setWinners((now) => now.map((id, place) => (place === index ? squadId : id)));
  };
  return (
    <section className="stack">
      <h3>Results</h3>
      <div className="admin-form admin-form-two">
        {PLACE_NAMES.map((name, index) => (
          <div key={name} className="field">
            <label htmlFor={`place-${index}`}>
              {name}
              {event.points && `, ${event.points[index]} points`}
            </label>
            <select id={`place-${index}`} value={winners[index]} onChange={(changed) => choose(index, changed.target.value)}>
              <option value="">Nobody</option>
              {entries.map((entry) => (
                <option key={entry.squadId} value={entry.squadId}>
                  {entry.squad}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      <Failure error={save.error} />
      {isSaved && <Notice tone="good">Results are on the leaderboard.</Notice>}
      <div>
        <button type="button" className="btn" disabled={save.isBusy || winners.every((id) => !id)} aria-busy={save.isBusy} onClick={() => void save.run()}>
          Publish results
        </button>
      </div>
    </section>
  );
}

function Entries({ event }: { event: FestEvent }) {
  const { data, error, reload } = useApi<EntryRow[]>(`/admin/events/${event.id}/entries`);
  if (!data) return error ? <Failure error={error} onRetry={reload} /> : <Loading />;
  if (!data.length) return <p>No squads have entered yet.</p>;
  return (
    <>
      <section className="stack">
        <div className="spread">
          <h3>{data.length === 1 ? "1 squad" : `${data.length} squads`}</h3>
          <a href={`/api/admin/events/${event.id}/entries?format=csv`} download>
            Download as a spreadsheet
          </a>
        </div>
        <ul className="rows">
          {data.map((row) => (
            <li key={row.squadId}>
              <strong>{row.squad}</strong>, {row.college}
              <br />
              {row.players}
              <br />
              <span className="muted">
                Call {row.leader}: {row.phone}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <Results event={event} entries={data} />
    </>
  );
}

export function EventsPanel() {
  const { data: events, error, reload } = useEvents();
  const [openId, setOpenId] = useState<string>();
  if (!events) return error ? <Failure error={error} onRetry={reload} /> : <Loading />;
  return (
    <ul className="rows">
      {events.map((event) => (
        <li key={event.id} className="stack">
          <div className="spread">
            <button type="button" className="link" aria-expanded={openId === event.id} onClick={() => setOpenId(openId === event.id ? undefined : event.id)}>
              {event.name}
            </button>
            <span>
              Day {event.day}, {timeRange(event)} <StatusTag status={event.status} />
            </span>
          </div>
          {openId === event.id && (
            <div className="edit">
              <EditForm event={event} />
              <Entries event={event} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
