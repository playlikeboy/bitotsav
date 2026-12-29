import { type CSSProperties, useState } from "react";
import { CREATURE_WIDTH, drawCreature, SPECIES } from "../art/creatures.ts";
import { groundInBeat } from "../art/gait.ts";
import { Walker } from "../art/Walker.tsx";

const PACE = 0.95;
/** Width of the animal and of one tooth of the ground, in pixels. `motion.css` has the same numbers. */
const ANIMAL = 136;
const TOOTH = 14;
const SEED = "loading";

/** Something is on its way: one of the animals walks on the spot, over ground that moves at its speed. */
export function Loading({ what = "Loading" }: { what?: string }) {
  const [species] = useState(() => SPECIES[Math.floor(Math.random() * SPECIES.length)] ?? "elephant");
  const speed = (groundInBeat(species) * PACE * ANIMAL) / CREATURE_WIDTH;
  return (
    <div className="loading" role="status" style={{ "--step": `${(TOOTH / speed).toFixed(3)}s` } as CSSProperties}>
      {/* The ground runs to the left, so an animal that faces left is mirrored, or it would walk backwards. */}
      <div className={`loading-animal ${drawCreature(SEED, undefined, species).facesLeft ? "loading-mirrored" : ""}`} aria-hidden="true">
        <Walker seed={SEED} species={species} isEndless pace={PACE} />
        <div className="loading-ground" />
      </div>
      <p className="muted">{what}…</p>
    </div>
  );
}
