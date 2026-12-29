import { type FestEvent, minutesFor, PLACES, type Place, type Trip } from "@bitotsav/shared";
import type { FormEvent } from "react";
import { Icon } from "../icons.tsx";
import { KIND_NAMES } from "./PlaceCard.tsx";

interface Found {
  key: string;
  name: string;
  about: string;
  place: Place;
}
const MAX_FOUND = 8;

/** Places by name, then events by name, because people also look for "Battle of Bands". */
function search(query: string, events: readonly FestEvent[]): Found[] {
  const wanted = query.trim().toLowerCase();
  const places = PLACES.filter((place) => place.name.toLowerCase().includes(wanted));
  const shows = events.flatMap((event): Found[] => {
    const place = PLACES.find((candidate) => candidate.id === event.placeId);
    return place && event.name.toLowerCase().includes(wanted) ? [{ key: event.id, name: event.name, about: place.name, place }] : [];
  });
  return [...places.map((place) => ({ key: place.id, name: place.name, about: KIND_NAMES[place.kind], place })), ...shows].slice(0, MAX_FOUND);
}

interface PlaceSearchProps {
  query: string;
  events: readonly FestEvent[];
  /** Walks from where someone is, when that is known. */
  trip: Trip | null;
  onQuery: (query: string) => void;
  onChoose: (id: string) => void;
}

export function PlaceSearch({ query, events, trip, onQuery, onChoose }: PlaceSearchProps) {
  const isSearching = query.trim() !== "";
  const found = isSearching ? search(query, events) : [];
  const takeFirst = (event: FormEvent) => {
    event.preventDefault();
    if (found[0]) onChoose(found[0].place.id);
  };
  return (
    <search className="map-search">
      <form onSubmit={takeFirst}>
        <Icon name="search" />
        <input
          type="search"
          aria-label="Search places and events"
          placeholder="Search for a place"
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />
      </form>
      {isSearching && (
        <div className="map-found">
          {found.map(({ key, name, about, place }) => (
            <button key={key} type="button" onClick={() => onChoose(place.id)}>
              <span>
                {name} <span className="muted small">{about}</span>
              </span>
              {trip && <span className="muted nowrap">{minutesFor(trip.metres(place.at))} min</span>}
            </button>
          ))}
          {!found.length && <p>No place or event with that name on the map.</p>}
        </div>
      )}
    </search>
  );
}
