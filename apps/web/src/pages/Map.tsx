import { boxOf, findPlace, minutesFor, PLACES, type Place, type Route, type Spot, type Trip, walkFrom } from "@bitotsav/shared";
import { type ReactNode, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { CampusMap, type Look, type Pin } from "../components/CampusMap.tsx";
import { PlaceCard } from "../components/directions/PlaceCard.tsx";
import { PlaceSearch } from "../components/directions/PlaceSearch.tsx";
import { Planner, type Start } from "../components/directions/Planner.tsx";
import { RouteLine } from "../components/directions/RouteLine.tsx";
import { WalkScreen } from "../components/directions/WalkScreen.tsx";
import { WhereNote } from "../components/directions/WhereNote.tsx";
import { Icon } from "../components/icons.tsx";
import { Choices, useTitle } from "../components/parts.tsx";
import { useEvents, useNow } from "../lib/fest.ts";
import { isStill } from "../lib/motion.ts";
import { useSettled, useWhereabouts, type Whereabouts } from "../lib/whereabouts.ts";

const KINDS = [
  { value: "all", label: "Everything" },
  { value: "venue", label: "Stages" },
  { value: "food", label: "Food" },
  { value: "help", label: "Cash and help" },
  { value: "hostel", label: "Hostels" },
  { value: "landmark", label: "Landmarks" },
] as const;
type Filter = (typeof KINDS)[number]["value"];

/** Walking times are worked out again only after someone has moved this far. */
const SETTLE_METRES = 20;

const readStart = (from: string | null, to: Place | null): Start | null => {
  if (from === "me") return "me";
  const place = findPlace(from);
  return place && place !== to ? place : null;
};

/** The place and both ends of a walk live in the address, so any of it can be shared. */
function useChoice() {
  const [params, setParams] = useSearchParams();
  const to = findPlace(params.get("place"));
  const from = to && readStart(params.get("from"), to);
  const go = (next: { place?: string; from?: string }, isNewPage = false) =>
    setParams(
      Object.entries(next).filter((entry): entry is [string, string] => Boolean(entry[1])),
      { replace: !isNewPage, preventScrollReset: true },
    );
  return { to, from, go };
}

function pinsFor(kind: Filter, ends: readonly (Place | null)[], isPlanning: boolean): Pin[] {
  const chosen = ends.filter((place) => place !== null);
  const others = isPlanning ? [] : PLACES.filter((place) => (kind === "all" || place.kind === kind) && !chosen.includes(place));
  return [...others, ...chosen].map(({ id, at, name, kind: placeKind }) => ({ id, at, label: name, kind: placeKind }));
}

/** What the map should show for a choice. It changes with the choice, not with every step someone takes. */
function useLook(key: string, target: Look | null): [Look | null, (look: Look) => void] {
  const [look, setLook] = useState({ key: "", look: null as Look | null });
  if (look.key !== key) setLook({ key, look: target });
  return [look.look, (next) => setLook({ key, look: next })];
}

interface PlaceListProps {
  kind: Filter;
  trip: Trip | null;
  onChoose: (id: string) => void;
}

function PlaceList({ kind, trip, onChoose }: PlaceListProps) {
  const shown = PLACES.filter((place) => kind === "all" || place.kind === kind).map((place) => ({ place, metres: trip?.metres(place.at) ?? 0 }));
  return (
    <div className="place-list">
      {shown
        .toSorted((a, b) => a.metres - b.metres)
        .map(({ place, metres }) => (
          <button key={place.id} type="button" onClick={() => onChoose(place.id)}>
            {place.name}
            {trip && <span className="muted nowrap">{minutesFor(metres)} min</span>}
          </button>
        ))}
    </div>
  );
}

interface ExploreProps {
  chosen: Place | null;
  isByHand: boolean;
  /** Hidden while people type, because the search shows its own list. */
  list: ReactNode;
  trip: Trip | null;
  whereabouts: Whereabouts;
  onDirections: () => void;
  onClose: () => void;
}

/** The panel before there is a walk: one place, or all of them. */
function Explore({ chosen, isByHand, list, trip, whereabouts, onDirections, onClose }: ExploreProps) {
  const title = useRef<HTMLHeadingElement>(null);
  const { data: events = [] } = useEvents();
  const { data: now } = useNow();
  const close = () => {
    onClose();
    title.current?.focus({ preventScroll: true });
  };
  return (
    <>
      <h1 ref={title} tabIndex={-1} className={chosen ? "sr-only" : ""}>
        Campus map
      </h1>
      {chosen && (
        <PlaceCard
          key={chosen.id}
          place={chosen}
          events={events.filter((event) => event.placeId === chosen.id)}
          startDate={now?.settings.startDate}
          metres={trip?.metres(chosen.at) ?? null}
          takesFocus={isByHand}
          onDirections={onDirections}
          onClose={close}
        />
      )}
      <WhereNote whereabouts={whereabouts} to={chosen} />
      {whereabouts.where.state === "found" && (
        <p className="small muted">
          Your location stays on this phone.{" "}
          <button type="button" className="link" onClick={whereabouts.stop}>
            Stop using it
          </button>
        </p>
      )}
      {list}
      <p className="small muted">Some 2026 venues, such as Shorbagh-2 and CAT Hall, are not on this map yet. Ask a volunteer.</p>
    </>
  );
}

/** Moves the map to someone as soon as the phone knows where they are. */
function useFindMe(me: Spot | null, start: () => void, onFound: (look: Look) => void): () => void {
  const [isAwaited, setIsAwaited] = useState(false);
  if (isAwaited && me) {
    setIsAwaited(false);
    onFound({ at: me });
  }
  return () => {
    start();
    setIsAwaited(true);
  };
}

export default function MapPage() {
  const page = useRef<HTMLDivElement>(null);
  const [kind, setKind] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  /** Where the walk under way began. It goes on when the phone loses its position. */
  const [walkStart, setWalkStart] = useState<Spot | null>(null);
  /** Focus moves to a card only after someone chose it, never when the page opens. */
  const [isByHand, setIsByHand] = useState(false);
  const { data: events = [] } = useEvents();
  const whereabouts = useWhereabouts();
  const { where } = whereabouts;
  const { to, from, go } = useChoice();
  // Going back in the browser leaves the walk too, or it would open again over the next place.
  if (walkStart && from !== "me") setWalkStart(null);
  useTitle(from && to ? `Walk to ${to.name} | Bitotsav` : "Bitotsav campus map");

  const me = where.state === "found" ? where.at : null;
  const settled = useSettled(me, SETTLE_METRES);
  const trip = useMemo(() => settled && walkFrom(settled), [settled]);
  const route = useMemo((): Route | null => {
    if (!from || !to) return null;
    return from === "me" ? (trip?.route(to.at) ?? null) : walkFrom(from.at).route(to.at);
  }, [from, to, trip]);

  const lookKey = [to?.id, from === "me" ? "me" : from?.id, route !== null].join();
  const [look, setLook] = useLook(lookKey, route ? { box: boxOf(route.line) } : to && { at: to.at });
  const findMe = useFindMe(me, whereabouts.start, setLook);

  const showMap = () => page.current?.scrollIntoView({ behavior: isStill() ? "auto" : "smooth" });
  const choose = (id: string) => {
    setQuery("");
    setIsByHand(true);
    go({ place: id }, !to);
    showMap();
  };
  const plan = () => {
    if (!to) return;
    setIsByHand(true);
    go({ place: to.id, from: "me" }, true);
    whereabouts.start();
    showMap();
  };
  const show = (at: Spot) => {
    setLook({ at });
    showMap();
  };
  const pins = useMemo(() => pinsFor(kind, [from === "me" ? null : from, to], from !== null), [kind, from, to]);

  return (
    <div className="map-page" ref={page}>
      {/* The panel slides over the map, so anything here that takes focus must come back into view. */}
      <section className="map-stage" aria-label="Map and search" onFocus={() => (page.current?.getBoundingClientRect().top ?? 0) < 0 && showMap()}>
        <CampusMap
          label="Campus map"
          pins={pins}
          selectedId={to?.id}
          you={where.state === "found" ? where : null}
          look={look}
          onSelect={from ? undefined : choose}
          tools={
            <button type="button" className="map-tool" aria-label="Where am I?" aria-pressed={me !== null} onClick={findMe}>
              <Icon name="locate" />
            </button>
          }
        >
          {route && <RouteLine key={lookKey} route={route} />}
        </CampusMap>
        {!from && (
          <div className="map-over">
            <PlaceSearch query={query} events={events} trip={trip} onQuery={setQuery} onChoose={choose} />
            {!query.trim() && <Choices label="Show" options={KINDS} value={kind} onChange={setKind} />}
          </div>
        )}
      </section>
      <div className="map-side">
        {from && to ? (
          <Planner
            from={from}
            to={to}
            route={route}
            whereabouts={whereabouts}
            takesFocus={isByHand}
            onChange={(start, end) => go({ place: end, from: start })}
            onShow={show}
            onStart={() => setWalkStart(me)}
            onClose={() => go({ place: to.id })}
          />
        ) : (
          <Explore
            chosen={to}
            isByHand={isByHand}
            list={!query.trim() && <PlaceList kind={kind} trip={trip} onChoose={choose} />}
            trip={trip}
            whereabouts={whereabouts}
            onDirections={plan}
            onClose={() => go({})}
          />
        )}
      </div>
      {walkStart && to && (
        <WalkScreen
          from={walkStart}
          to={to}
          whereabouts={whereabouts}
          onClose={(hasArrived) => {
            setWalkStart(null);
            if (hasArrived) go({ place: to.id });
          }}
        />
      )}
    </div>
  );
}
