import { type FestEvent, metresText, minutesFor, type Place } from "@bitotsav/shared";
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { dayLabel, timeRange } from "../../lib/fest.ts";

export const KIND_NAMES: Record<Place["kind"], string> = {
  venue: "Stage",
  food: "Food",
  help: "Cash and help",
  hostel: "Hostel",
  landmark: "Landmark",
};

interface PlaceCardProps {
  place: Place;
  events: readonly FestEvent[];
  startDate: string | null | undefined;
  /** Metres on foot from where someone is, when that is known. */
  metres: number | null;
  /** Someone chose this place just now, so reading should go on from here. */
  takesFocus: boolean;
  onDirections: () => void;
  onClose: () => void;
}

export function PlaceCard({ place, events, startDate, metres, takesFocus, onDirections, onClose }: PlaceCardProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takesFocus) heading.current?.focus({ preventScroll: true });
  }, [takesFocus]);
  return (
    <section className="place-card on-haldi" aria-label={place.name}>
      <div className="place-card-top">
        <div>
          <h2 ref={heading} tabIndex={-1}>
            {place.name}
          </h2>
          <p>{metres === null ? KIND_NAMES[place.kind] : `${minutesFor(metres)} min walk, ${metresText(metres)}`}</p>
        </div>
        <button type="button" className="btn" onClick={onDirections}>
          Directions
        </button>
      </div>
      {events.length > 0 && (
        <ul className="stack">
          {events.map((event) => (
            <li key={event.id}>
              <Link to={`/events/${event.id}`}>{event.name}</Link>
              <br />
              {dayLabel(event.day, startDate)}, {timeRange(event)}
            </li>
          ))}
        </ul>
      )}
      <div>
        <button type="button" className="link" onClick={onClose}>
          Close
        </button>
      </div>
    </section>
  );
}
