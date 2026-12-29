import { continueWalk, cueFor, follow, headingAt, metresText, minutesFor, PLACES, type Place, type Route, type Spot, startWalk, type Walk } from "@bitotsav/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bloom } from "../../art/Bloom.tsx";
import { useAwake } from "../../lib/awake.ts";
import { CAN_SPEAK, useVoice } from "../../lib/voice.ts";
import type { Where, Whereabouts } from "../../lib/whereabouts.ts";
import { CampusMap, type Look, type Pin } from "../CampusMap.tsx";
import { Icon } from "../icons.tsx";
import { RouteLine } from "./RouteLine.tsx";
import { StepList, TURN_ICONS } from "./StepList.tsx";
import { ROUGH_METRES } from "./WhereNote.tsx";
import "../../styles/walk.css";

/** Moves along the route with every reading from the phone, and takes a new route when someone leaves it. */
function useWalk(from: Spot, to: Place, where: Where): Walk {
  const [walk, setWalk] = useState(() => startWalk(from, to.at));
  useEffect(() => {
    if (where.state === "found") setWalk((last) => continueWalk(last, where.at, where.accuracy));
  }, [where]);
  return walk;
}

/** The words to speak. They change only at a new instruction, never with every metre. */
function useSaid(key: string, words: string): string {
  const [said, setSaid] = useState({ key, words });
  if (said.key === key) return said.words;
  setSaid({ key, words });
  return words;
}

const PASSING_METRES = 60;
/** The places people walk past, and the one they are walking to. */
const pinsAlong = (route: Route, to: Place): Pin[] =>
  PLACES.filter((place) => place.id === to.id || follow(route, place.at).off < PASSING_METRES).map(({ id, at, name, kind }) => ({ id, at, label: name, kind }));

const SNAP_METRES = 20;
/** On the route the dot sits on the road, because phones wander by a few metres. */
function dotFor({ route, progress, strays }: Walk, where: Where) {
  if (where.state !== "found") return { at: progress.at };
  const isOnRoute = strays === 0 && progress.off < SNAP_METRES;
  return { at: isOnRoute ? progress.at : where.at, accuracy: where.accuracy, heading: where.heading ?? (isOnRoute ? headingAt(route, progress.along) : null) };
}

const NEW_ROUTE_METRES = 25;
function noteFor(walk: Walk, { where, isQuiet }: Whereabouts): string | null {
  if (where.state === "away") return "You have left the campus map. It carries on when you are back.";
  if (where.state === "denied") return "This page may no longer see your location.";
  if (isQuiet) return "No fresh position from your phone. Keep to the steps.";
  if (where.state === "found" && where.accuracy > ROUGH_METRES) return `Your phone is only sure to about ${metresText(where.accuracy)}.`;
  if (walk.reroutes > 0 && walk.progress.along < NEW_ROUTE_METRES) return "You went another way, so here is a new route.";
  return null;
}

const clockFormat = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
const MINUTE_MS = 60_000;

function Banner({ walk, place }: { walk: Walk; place: string }) {
  const cue = cueFor(walk, place);
  const isSettingOff = cue.turn === "start";
  return (
    // The key makes a new instruction slide in. Distances change without moving anything.
    <div className="walk-next" key={cue.key.split(":").slice(0, 2).join()}>
      <Icon name={TURN_ICONS[cue.turn]} />
      <div>
        <p className="walk-metres">{isSettingOff ? "Set off" : metresText(cue.metres)}</p>
        <p className="walk-text">{cue.text}</p>
        {cue.after && (
          <p className="walk-after">
            Then {isSettingOff && `in ${metresText(cue.metres)} `}
            {cue.after}
          </p>
        )}
      </div>
    </div>
  );
}

function Arrived({ walk, to, onDone }: { walk: Walk; to: Place; onDone: () => void }) {
  const done = useRef<HTMLButtonElement>(null);
  useEffect(() => done.current?.focus(), []);
  const last = walk.route.steps.at(-1)?.turn;
  const side = last === "arrive-left" ? "It is on your left." : last === "arrive-right" ? "It is on your right." : "It is right in front of you.";
  return (
    <section className="walk-there on-haldi">
      <Bloom stage="blaze" />
      <div>
        <h2>{to.name}</h2>
        <p>You have arrived. {side}</p>
      </div>
      <button ref={done} type="button" className="btn btn-wide" onClick={onDone}>
        Done
      </button>
    </section>
  );
}

interface BarProps {
  walk: Walk;
  isVoiceOn: boolean;
  hasSteps: boolean;
  onVoice: () => void;
  onSteps: () => void;
  onEnd: () => void;
}

function Bar({ walk: { route, progress }, isVoiceOn, hasSteps, onVoice, onSteps, onEnd }: BarProps) {
  const minutes = minutesFor(progress.left);
  const share = Math.round((progress.along / Math.max(1, route.metres)) * 100);
  return (
    <div className="walk-bar">
      <div className="walk-comb" aria-hidden="true">
        <span style={{ clipPath: `inset(0 ${100 - share}% 0 0)` }} />
      </div>
      <p className="walk-left">
        <strong>{minutes} min</strong> {metresText(progress.left)}
        <span>There by {clockFormat.format(Date.now() + minutes * MINUTE_MS)}</span>
      </p>
      <div className="walk-buttons">
        <button type="button" aria-label="Steps" aria-expanded={hasSteps} onClick={onSteps}>
          <Icon name="steps" />
        </button>
        {CAN_SPEAK && (
          <button type="button" aria-label="Spoken directions" aria-pressed={isVoiceOn} onClick={onVoice}>
            <Icon name={isVoiceOn ? "voice" : "hush"} />
          </button>
        )}
        <button type="button" className="walk-end" onClick={onEnd}>
          End
        </button>
      </div>
    </div>
  );
}

interface WalkScreenProps {
  from: Spot;
  to: Place;
  whereabouts: Whereabouts;
  onClose: (hasArrived: boolean) => void;
}

/** Fills the screen while someone walks, with the next turn at the top and what is left at the bottom. */
export function WalkScreen({ from, to, whereabouts, onClose }: WalkScreenProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [isFree, setIsFree] = useState(false);
  const [isNorthUp, setIsNorthUp] = useState(false);
  const [hasSteps, setHasSteps] = useState(false);
  const [look, setLook] = useState<Look | null>(null);

  const walk = useWalk(from, to, whereabouts.where);
  const { route, progress, reroutes, hasArrived } = walk;
  const cue = cueFor(walk, to.name);
  const said = useSaid(hasArrived ? "arrived" : cue.key, hasArrived ? `You have arrived at ${to.name}.` : cue.spoken);
  const voice = useVoice(said);
  useAwake(!hasArrived);
  useEffect(() => {
    dialog.current?.showModal();
    // Otherwise the map takes focus and draws a ring around the whole screen.
    dialog.current?.focus();
  }, []);

  const you = dotFor(walk, whereabouts.where);
  const pins = useMemo(() => pinsAlong(route, to), [route, to]);
  const bearing = isNorthUp ? 0 : Math.round(headingAt(route, progress.along));
  const note = noteFor(walk, whereabouts) ?? (voice.isSilent ? "This phone has no English voice of its own, so nothing is read out." : null);
  const showStep = (at: Spot) => {
    setIsFree(true);
    setHasSteps(false);
    setLook({ at });
  };
  const close = () => dialog.current?.close();

  return (
    <dialog ref={dialog} className="walk" tabIndex={-1} aria-label={`Walking to ${to.name}`} onClose={() => onClose(hasArrived)}>
      <p className="sr-only" role="status">
        {said}
      </p>
      {!hasArrived && (
        <div className="walk-top on-palash">
          <Banner walk={walk} place={to.name} />
        </div>
      )}
      <div className="walk-map">
        <CampusMap
          label={`Route to ${to.name}`}
          pins={pins}
          selectedId={to.id}
          you={you}
          look={look}
          follow={isFree ? null : { at: you.at, bearing }}
          onMove={() => setIsFree(true)}
          tools={
            <button type="button" className="map-tool" aria-label="Keep north at the top" aria-pressed={isNorthUp} onClick={() => setIsNorthUp((is) => !is)}>
              <span style={{ transform: `rotate(${-bearing}deg)` }}>
                <Icon name="compass" />
              </span>
            </button>
          }
        >
          <RouteLine key={reroutes} route={route} along={progress.along} />
        </CampusMap>
        {note && !hasArrived && (
          <p className="walk-note" role="status">
            {note}
          </p>
        )}
        {isFree && (
          <button type="button" className="btn walk-back" onClick={() => setIsFree(false)}>
            Back to me
          </button>
        )}
        {hasSteps && !hasArrived && (
          <div className="walk-steps">
            <StepList route={route} place={to.name} next={progress.next} onShow={showStep} />
          </div>
        )}
      </div>
      {hasArrived ? (
        <Arrived walk={walk} to={to} onDone={close} />
      ) : (
        <Bar walk={walk} isVoiceOn={voice.isOn} hasSteps={hasSteps} onVoice={voice.toggle} onSteps={() => setHasSteps((has) => !has)} onEnd={close} />
      )}
    </dialog>
  );
}
