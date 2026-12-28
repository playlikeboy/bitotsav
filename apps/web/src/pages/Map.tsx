import { distance, type FestEvent, findPlace, locate, PLACES, type Place, walkMinutes } from "@bitotsav/shared";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { CampusMap } from "../components/CampusMap.tsx";
import { Choices, useTitle } from "../components/parts.tsx";
import { dayLabel, timeRange, useEvents, useNow } from "../lib/fest.ts";

const KINDS = [
  { value: "all", label: "Everything" },
  { value: "venue", label: "Stages" },
  { value: "food", label: "Food" },
  { value: "help", label: "Cash and help" },
  { value: "hostel", label: "Hostels" },
  { value: "landmark", label: "Landmarks" },
] as const;
type Filter = (typeof KINDS)[number]["value"];

type Where = { state: "off" | "looking" | "away" | "denied"; at: null } | { state: "found"; at: [number, number] };
const NOWHERE: Where = { state: "off", at: null };

function useWhereabouts() {
  const [where, setWhere] = useState<Where>(NOWHERE);
  const [isOn, setIsOn] = useState(false);
  useEffect(() => {
    if (!isOn) return undefined;
    setWhere({ state: "looking", at: null });
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const at = locate(coords.latitude, coords.longitude);
        setWhere(at ? { state: "found", at } : { state: "away", at: null });
      },
      () => setWhere({ state: "denied", at: null }),
      { enableHighAccuracy: true, maximumAge: 10_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [isOn]);
  return { where, isOn, toggle: () => setIsOn((on) => !on) };
}

const WHERE_NOTES: Partial<Record<Where["state"], string>> = {
  looking: "Finding you…",
  away: "You are off the campus map, so there is no walking time yet.",
  denied: "Your phone would not share its location. Allow it in your browser settings.",
};

interface PlaceCardProps {
  place: Place;
  events: readonly FestEvent[];
  startDate: string | null | undefined;
  you: [number, number] | null;
  onClose: () => void;
}

function PlaceCard({ place, events, startDate, you, onClose }: PlaceCardProps) {
  return (
    <section className="place-card on-haldi" aria-live="polite">
      <div className="spread">
        <h2>{place.name}</h2>
        <button type="button" className="link" onClick={onClose}>
          Close
        </button>
      </div>
      {you && (
        <p>
          About {walkMinutes(you, place.at)} min on foot, {Math.round(distance(you, place.at) / 10) * 10} m away.
        </p>
      )}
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
    </section>
  );
}

export default function MapPage() {
  useTitle("Bitotsav campus map");
  const [params, setParams] = useSearchParams();
  const [kind, setKind] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const { data: events } = useEvents();
  const { data: now } = useNow();
  const { where, isOn, toggle } = useWhereabouts();

  const chosen = findPlace(params.get("place"));
  const choose = (id: string | null) => setParams(id ? { place: id } : {}, { replace: true, preventScrollReset: true });
  const shown = useMemo(
    () => PLACES.filter((place) => (kind === "all" || place.kind === kind) && place.name.toLowerCase().includes(query.trim().toLowerCase())),
    [kind, query],
  );
  const pins = useMemo(
    () => [...shown, ...(chosen && !shown.includes(chosen) ? [chosen] : [])].map((place) => ({ id: place.id, at: place.at, label: place.name, kind: place.kind })),
    [shown, chosen],
  );

  return (
    <div className="map-page">
      <CampusMap label="Campus map" pins={pins} selectedId={chosen?.id} you={where.at} focus={chosen?.at ?? where.at} onSelect={choose} />
      <div className="map-side">
        <div className="spread">
          <h1>Campus map</h1>
          <button type="button" className="btn btn-small" aria-pressed={isOn} onClick={toggle}>
            {isOn ? "Stop following me" : "Where am I?"}
          </button>
        </div>
        {WHERE_NOTES[where.state] && <p role="status">{WHERE_NOTES[where.state]}</p>}
        {chosen && (
          <PlaceCard
            place={chosen}
            events={events?.filter((event) => event.placeId === chosen.id) ?? []}
            startDate={now?.settings.startDate}
            you={where.at}
            onClose={() => choose(null)}
          />
        )}
        <Choices label="Show" options={KINDS} value={kind} onChange={setKind} />
        <input
          className="input"
          type="search"
          aria-label="Search places"
          placeholder="Search for a place"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="place-list">
          {shown.map((place) => (
            <button key={place.id} type="button" onClick={() => choose(place.id)}>
              {place.name}
              {where.at && <span className="muted nowrap">{walkMinutes(where.at, place.at)} min</span>}
            </button>
          ))}
          {!shown.length && <p>No place with that name on the map.</p>}
        </div>
        <p className="small muted">Some 2026 venues, such as Shorbagh-2 and CAT Hall, are not on this map yet. Ask a volunteer.</p>
      </div>
    </div>
  );
}
