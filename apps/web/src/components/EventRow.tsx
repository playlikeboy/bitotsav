import type { EventStatus, FestEvent } from "@bitotsav/shared";
import { Link } from "react-router";
import { teamSize, timeRange, useSavedEvents } from "../lib/fest.ts";
import { Icon } from "./icons.tsx";

const STATUS: Partial<Record<EventStatus, { label: string; tone: string }>> = {
  live: { label: "On now", tone: "tag-live" },
  delayed: { label: "Delayed", tone: "tag-haldi" },
  cancelled: { label: "Cancelled", tone: "tag-bad" },
  done: { label: "Finished", tone: "" },
};

export function StatusTag({ status }: { status: EventStatus }) {
  const known = STATUS[status];
  return known ? <span className={`tag ${known.tone}`}>{known.label}</span> : null;
}

interface SaveButtonProps {
  event: Pick<FestEvent, "id" | "name">;
  /** Shows words next to the star. */
  isNamed?: boolean;
}

export function SaveButton({ event, isNamed }: SaveButtonProps) {
  const { ids, toggle } = useSavedEvents();
  const isSaved = ids.includes(event.id);
  return (
    <button
      type="button"
      className={`star ${isNamed ? "star-named" : ""}`}
      aria-pressed={isSaved}
      aria-label={isNamed ? undefined : `Save ${event.name} to your plan`}
      onClick={() => toggle(event.id)}
    >
      <Icon name="star" />
      {isNamed && (isSaved ? "In your plan" : "Save to your plan")}
    </button>
  );
}

export const EventRow = ({ event, note }: { event: FestEvent; note?: string | undefined }) => (
  <div className="event-row">
    <Link to={`/events/${event.id}`}>
      <h3>{event.name}</h3>
      <p>
        {timeRange(event)}, {event.venue}
      </p>
      <p className="muted">
        {event.category}, {teamSize(event).toLowerCase()}
      </p>
      {event.notice && <p className="event-note">{event.notice}</p>}
      {note && <p className="event-note">{note}</p>}
    </Link>
    <StatusTag status={event.status} />
    <SaveButton event={event} />
  </div>
);
