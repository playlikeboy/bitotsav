import { type CSSProperties, useState } from "react";
import { Link } from "react-router";
import { Creature } from "../art/Creature.tsx";
import { herdSeed } from "../art/herd.ts";
import { addBeat, NO_BEATS, speedOf } from "../lib/beats.ts";
import { playDhol } from "../lib/sound.ts";
import "../styles/landing.css";

const DANCERS = ["peacock", "elephant", "deer"] as const;

type Side = "deep" | "sharp";
const SIDES: readonly { side: Side; label: string; x: number }[] = [
  { side: "deep", label: "Deep side", x: 190 },
  { side: "sharp", label: "Sharp side", x: 810 },
];

/** The drum lies on its side, the way a wall painter would show it: both skins at once. */
const Drum = ({ hits }: { hits: Record<Side, number> }) => (
  <svg viewBox="0 0 1000 460" className="dhol-drum" aria-hidden="true">
    <path d="M190 70C380 6 620 6 810 70v320c-190 64-430 64-620 0z" className="dhol-wood" />
    <path d="M262 74l62 312 62-326 58 340 58-346 58 346 58-340 62 326 60-312" className="dhol-rope" />
    <path d="M430 34v392M446 33v394M554 33v394M570 34v392" className="dhol-rope" />
    <path
      d="M462 60l38 30 38-30M462 100l38 30 38-30M462 140l38 30 38-30M462 180l38 30 38-30M462 220l38 30 38-30M462 260l38 30 38-30M462 300l38 30 38-30M462 340l38 30 38-30M462 380l38 30 38-30"
      className="dhol-rope"
    />
    {SIDES.map(({ side, x }) => (
      <g key={side}>
        <ellipse cx={x} cy={230} rx={104} ry={186} className="dhol-rim" />
        <ellipse cx={x} cy={230} rx={82} ry={160} className="dhol-skin" />
        <ellipse cx={x} cy={230} rx={side === "deep" ? 34 : 22} ry={side === "deep" ? 66 : 44} className="dhol-spot" />
        {hits[side] > 0 && <ellipse key={hits[side]} cx={x} cy={230} rx={82} ry={160} className="dhol-ring" />}
      </g>
    ))}
  </svg>
);

/** A dhol to hit, right on the page. The animals dance to it, and the battle is one tap away. */
export function Dhol() {
  const [beats, setBeats] = useState(NO_BEATS);
  const [hits, setHits] = useState<Record<Side, number>>({ deep: 0, sharp: 0 });
  const speed = speedOf(beats);
  const hit = (side: Side) => {
    playDhol(side === "deep");
    setBeats((last) => addBeat(last, performance.now()));
    setHits((last) => ({ ...last, [side]: last[side] + 1 }));
  };
  return (
    <div className="dhol-stage">
      <div className="dhol-hit" data-step={beats.count ? beats.count % 2 : undefined}>
        <div className="dhol-dancers" aria-hidden="true">
          {DANCERS.map((species, index) => (
            <span key={species} style={{ "--turn": index } as CSSProperties}>
              <Creature seed={herdSeed(species)} species={species} />
            </span>
          ))}
        </div>
        <Drum hits={hits} />
        {SIDES.map(({ side, label }) => (
          // A mouse beats as it goes down. A finger beats as it lifts, because until then it may be scrolling past.
          // Keys and screen readers send a click without a pointer, and that has no detail.
          <button
            key={side}
            type="button"
            onPointerDown={({ pointerType }) => pointerType !== "touch" && hit(side)}
            onPointerUp={({ pointerType }) => pointerType === "touch" && hit(side)}
            onClick={({ detail }) => detail === 0 && hit(side)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="dhol-talk">
        <p className="large">
          {beats.count === 0 ? "In a dhol battle, half the fest drums against the other half." : `${beats.count} ${beats.count === 1 ? "beat" : "beats"}`}
          {speed !== null && `, ${speed.toFixed(1)} a second`}
        </p>
        <Link to="/play/dhol" className="btn">
          Join a dhol battle
        </Link>
      </div>
    </div>
  );
}
