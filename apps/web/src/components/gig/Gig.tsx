import type { FestEvent } from "@bitotsav/shared";
import { type CSSProperties, Fragment, type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Creature } from "../../art/Creature.tsx";
import { Walker } from "../../art/Walker.tsx";
import { feel } from "../../lib/feel.ts";
import { longestWord, type Player, showOf } from "../../lib/show.ts";
import { Rig, Tower } from "./Rig.tsx";

const FLAME = "M10 30C2 24 1 13 9 1c9 8 12 20 1 29Z";
/** Where the lighters are, in percent across the crowd, and how high they are held. */
const LIGHTERS = [
  [5, 0.5],
  [17, 0.9],
  [27, 0.3],
  [39, 0.7],
  [52, 0.2],
  [63, 0.9],
  [74, 0.4],
  [85, 0.8],
  [95, 0.5],
] as const;
/** Petals thrown up when the crowd cheers: sideways, up, turn, and how long after the first. */
const PETALS = Array.from({ length: 18 }, (_, index) => ({
  "--dx": `${(index - 8.5) * 5.4}cqi`,
  "--dy": `${-14 - ((index * 7) % 11) * 1.6}rem`,
  "--turn": `${((index * 137) % 360) - 180}deg`,
  "--n": (index * 5) % 9,
}));

const Mic = () => (
  <svg viewBox="0 0 30 150" className="mic" aria-hidden="true">
    <path d="M15 34v104M4 146h22M15 138 6 146M15 138l9 8" />
    <rect x="8" y="4" width="14" height="24" rx="7" />
  </svg>
);

/** The mic stands in the middle, or in front of someone who plays alone. */
const Band = ({ band, cheers }: { band: readonly Player[]; cheers: number }) => {
  const mic = Math.ceil(band.length / 2);
  return (
    <div className="gig-band" aria-hidden="true">
      {band.map((player, index) => (
        <Fragment key={player.seed}>
          {index === mic && <Mic />}
          <div className="gig-player" data-flipped={player.isFlipped || undefined} data-extra={player.isExtra || undefined}>
            <Walker key={cheers} seed={player.seed} species={player.species} pace={1.6} />
          </div>
        </Fragment>
      ))}
      {mic === band.length && <Mic />}
    </div>
  );
};

const Crowd = ({ crowd, cheers }: { crowd: readonly Player[]; cheers: number }) => (
  <div className="crowd" aria-hidden="true">
    <div key={`lights-${cheers}`} className="crowd-lights">
      {LIGHTERS.map(([at, height], index) => (
        <svg key={at} viewBox="0 0 20 32" className="lighter" style={{ left: `${at}%`, "--up": height, "--n": index } as CSSProperties} aria-hidden="true">
          <path d={FLAME} />
        </svg>
      ))}
    </div>
    <div key={cheers} className="crowd-row" data-cheering={cheers > 0 || undefined}>
      {crowd.map(({ seed, species, isFlipped }, index) => (
        <div key={seed} className="crowd-fan" style={{ "--n": (index * 5) % 7 } as CSSProperties}>
          <div data-flipped={isFlipped || undefined}>
            <Creature seed={seed} species={species} stamps={2} />
          </div>
        </div>
      ))}
    </div>
  </div>
);

const Burst = () => (
  <div className="burst" aria-hidden="true">
    {PETALS.map((throwing) => (
      <svg key={throwing["--dx"]} viewBox="0 0 20 32" style={throwing as CSSProperties} aria-hidden="true">
        <path d={FLAME} />
      </svg>
    ))}
  </div>
);

interface GigProps {
  event: FestEvent;
  /** Below the name on the screen. */
  children?: ReactNode;
  onCheer: () => void;
}

/** The top of an event page: its name on the screen of a stage, a band of animals, and a crowd to wake up. */
export function Gig({ event, children, onCheer }: GigProps) {
  const { paint, band, crowd } = useMemo(() => showOf(event), [event]);
  const [cheers, setCheers] = useState(0);
  const stage = useRef<HTMLElement>(null);
  const isDark = event.status === "cancelled" || event.status === "done";

  // Someone who came here by a tap hears the lamps go on. On a page that opens by itself the browser keeps this silent.
  useEffect(() => {
    if (!isDark) feel("lights");
  }, [isDark]);

  // The lights follow a mouse. On a phone they turn with the page, see `gig.css`.
  const aim = ({ pointerType, clientX }: PointerEvent) => {
    if (pointerType === "mouse") stage.current?.style.setProperty("--aim", String((clientX / innerWidth) * 2 - 1));
  };
  const cheer = () => {
    setCheers(cheers + 1);
    onCheer();
  };

  return (
    <section ref={stage} className="gig" data-paint={paint} data-dark={isDark || undefined} data-cheering={cheers > 0 || undefined} onPointerMove={aim}>
      <div className="gig-house">
        <Rig key={cheers} />
        <div className="gig-set">
          <Tower />
          <header className="gig-screen">
            <div className="gig-words" style={{ "--word": longestWord(event.name) } as CSSProperties}>
              <h1>{event.name}</h1>
              <p className="large">{event.about}</p>
              {children}
            </div>
          </header>
          <Tower />
        </div>
        <Band band={band} cheers={cheers} />
      </div>
      <div className="gig-pit">
        {cheers > 0 && <Burst key={cheers} />}
        <Crowd crowd={crowd} cheers={cheers} />
      </div>
      {!isDark && (
        <button type="button" className="btn gig-cheer" data-quiet onClick={cheer}>
          Make some noise
        </button>
      )}
    </section>
  );
}
