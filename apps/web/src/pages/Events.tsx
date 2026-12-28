import { CATEGORIES, eventsOverlap, type FestEvent } from "@bitotsav/shared";
import { useDeferredValue, useState } from "react";
import { Bloom, FEST_DAYS } from "../art/Bloom.tsx";
import { EventRow } from "../components/EventRow.tsx";
import { Choices, Empty, Failure, Loading, Page } from "../components/parts.tsx";
import { dayLabel, useEvents, useNow, useSavedEvents } from "../lib/fest.ts";
import "../styles/events.css";

const ALL = "all";
const SAVED = "saved";

const matches = (event: FestEvent, words: string) => `${event.name} ${event.about} ${event.venue} ${event.organizer}`.toLowerCase().includes(words.trim().toLowerCase());

const clashNote = (event: FestEvent, saved: readonly FestEvent[]) => {
  const other = saved.find((candidate) => candidate.id !== event.id && eventsOverlap(candidate, event));
  return other && `Same time as ${other.name}`;
};

export default function Events() {
  const { data: events, error, reload } = useEvents();
  const { data: now } = useNow();
  const { ids } = useSavedEvents();
  const [day, setDay] = useState(ALL);
  const [kind, setKind] = useState(ALL);
  const [query, setQuery] = useState("");
  const words = useDeferredValue(query);

  const startDate = now?.settings.startDate;
  const days = [...new Set(events?.map((event) => event.day))].sort((a, b) => a - b);
  const saved = events?.filter((event) => ids.includes(event.id)) ?? [];
  const shown = (events ?? []).filter(
    (event) =>
      (day === ALL || (day === SAVED ? ids.includes(event.id) : String(event.day) === day)) && (kind === ALL || event.category === kind) && matches(event, words),
  );

  return (
    <Page
      title="Events"
      lede={startDate === null ? "This is the Bitotsav ’26 line-up, so you can see what the fest is like. The new schedule replaces it here." : undefined}
    >
      <div className="filters">
        <Choices
          label="Day"
          value={day}
          onChange={setDay}
          options={[
            { value: ALL, label: "All days" },
            ...days.map((number) => ({ value: String(number), label: dayLabel(number, startDate) })),
            { value: SAVED, label: `Your plan${ids.length ? ` (${ids.length})` : ""}` },
          ]}
        />
        <Choices
          label="Type"
          value={kind}
          onChange={setKind}
          options={[{ value: ALL, label: "All types" }, ...CATEGORIES.map((category) => ({ value: category, label: category }))]}
        />
        <input
          className="input"
          type="search"
          aria-label="Search events"
          placeholder="Search by name, venue or club"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {!events && (error ? <Failure error={error} onRetry={reload} /> : <Loading what="Loading events" />)}
      <p className="sr-only" role="status">
        {events && `${shown.length} events shown`}
      </p>
      {days.map((number) => {
        const list = shown.filter((event) => event.day === number);
        if (!list.length) return null;
        const opening = FEST_DAYS[number - 1];
        return (
          <section key={number} className="day">
            <header className="day-head">
              {opening && <Bloom stage={opening.stage} />}
              <h2>{dayLabel(number, startDate)}</h2>
              {opening && (
                <p className="muted">
                  {opening.name}, {opening.means}
                </p>
              )}
            </header>
            <ul className="rows">
              {list.map((event) => (
                <li key={event.id}>
                  <EventRow event={event} note={ids.includes(event.id) ? clashNote(event, saved) : undefined} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {events && !shown.length && (
        <Empty species="fish">
          <p>{day === SAVED && !ids.length ? "Tap the star on an event to add it to your plan. Clashes show up here." : "No event matches that."}</p>
        </Empty>
      )}
    </Page>
  );
}
