import { Icon } from "../components/icons.tsx";
import { useIsStill } from "../lib/motion.ts";
import { Creature } from "./Creature.tsx";
import { CREATURE_HEIGHT, CREATURE_WIDTH, SPECIES } from "./creatures.ts";
import { beatsAfter, paint, WALK_SPEED } from "./gait.ts";
import { herdSeed, theHerd } from "./herd.ts";
import { type Draw, useFilm } from "./useFilm.ts";

/** Room from one nose to the next, in animal lengths. */
const SPACING = 1.12;

/** The animals walk to the right, and each one that leaves comes back in on the left. */
const drawHerd: Draw = (pen, { width, height, seconds }) => {
  const herd = theHerd();
  const scale = height / CREATURE_HEIGHT;
  const length = CREATURE_WIDTH * scale;
  const slot = Math.max(length * SPACING, (width + length) / herd.length);
  const walked = seconds * WALK_SPEED;
  herd.forEach((animal, index) => {
    const left = ((length + index * slot + walked * scale) % (slot * herd.length)) - length;
    if (left > width) return;
    pen.save();
    pen.translate(left, 0);
    pen.scale(scale, scale);
    // Everyone starts at a different point in their step.
    paint(pen, animal, index * 0.37 + beatsAfter(animal.species, walked));
    pen.restore();
  });
};

interface HerdProps {
  isWalking: boolean;
  onToggle: () => void;
  /** Plays the opening once more. */
  onReplay: () => void;
}

function WalkingHerd({ isWalking, onToggle, onReplay }: HerdProps) {
  const canvas = useFilm(drawHerd, isWalking);
  return (
    <div className="wall-walk">
      <canvas ref={canvas} className="wall-herd" aria-hidden="true" />
      <div className="wall-controls">
        <button type="button" onClick={onReplay}>
          <Icon name="replay" />
          <span className="sr-only">Watch the opening</span>
        </button>
        <button type="button" onClick={onToggle}>
          <Icon name={isWalking ? "pause" : "resume"} />
          <span className="sr-only">{isWalking ? "Stop the animals" : "Let the animals walk"}</span>
        </button>
      </div>
    </div>
  );
}

/** The painted animals along the bottom of the wall. They stand still for anyone who asks for less motion. */
export function Herd(props: HerdProps) {
  if (!useIsStill()) return <WalkingHerd {...props} />;
  return (
    <div className="wall-walk wall-still" aria-hidden="true">
      {SPECIES.map((species) => (
        <Creature key={species} seed={herdSeed(species)} species={species} />
      ))}
    </div>
  );
}
