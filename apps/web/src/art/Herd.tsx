import { useState } from "react";
import { Icon } from "../components/icons.tsx";
import { useIsStill } from "../lib/motion.ts";
import { Creature } from "./Creature.tsx";
import { CREATURE_HEIGHT, CREATURE_WIDTH, drawCreature, SPECIES, type Species } from "./creatures.ts";
import { type Animal, beatsAfter, paint, prepare, WALK_SPEED } from "./gait.ts";
import { type Draw, useFilm } from "./useFilm.ts";

const seedOf = (species: Species) => `home-${species}`;
/** Room from one nose to the next, in animal lengths. */
const SPACING = 1.12;

let herd: readonly Animal[] | undefined;

/** The animals walk to the right, and each one that leaves comes back in on the left. */
const drawHerd: Draw = (pen, { width, height, seconds }) => {
  herd ??= SPECIES.map((species) => prepare(drawCreature(seedOf(species), undefined, species)));
  const scale = height / CREATURE_HEIGHT;
  const length = CREATURE_WIDTH * scale;
  const slot = Math.max(length * SPACING, (width + length) / herd.length);
  const walked = seconds * WALK_SPEED;
  herd.forEach((animal, index) => {
    const left = ((length + index * slot + walked * scale) % (slot * SPECIES.length)) - length;
    if (left > width) return;
    pen.save();
    pen.translate(left, 0);
    pen.scale(scale, scale);
    // Everyone starts at a different point in their step.
    paint(pen, animal, index * 0.37 + beatsAfter(animal.species, walked));
    pen.restore();
  });
};

function WalkingHerd() {
  const [isWalking, setIsWalking] = useState(true);
  const canvas = useFilm(drawHerd, isWalking);
  return (
    <div className="wall-walk">
      <canvas ref={canvas} className="wall-herd" aria-hidden="true" />
      <button type="button" className="wall-pause" onClick={() => setIsWalking(!isWalking)}>
        <Icon name={isWalking ? "pause" : "resume"} />
        <span className="sr-only">{isWalking ? "Stop the animals" : "Let the animals walk"}</span>
      </button>
    </div>
  );
}

/** The painted animals along the bottom of the wall. They stand still for anyone who asks for less motion. */
export function Herd() {
  if (!useIsStill()) return <WalkingHerd />;
  return (
    <div className="wall-walk wall-still" aria-hidden="true">
      {SPECIES.map((species) => (
        <Creature key={species} seed={seedOf(species)} species={species} />
      ))}
    </div>
  );
}
