import { useMemo, useState } from "react";
import { useIsStill } from "../lib/motion.ts";
import { Creature, type CreatureProps, naming } from "./Creature.tsx";
import { CREATURE_HEIGHT, CREATURE_WIDTH, type CreatureArt, drawCreature } from "./creatures.ts";
import { type Animal, paint, prepare } from "./gait.ts";
import { type Draw, useFilm } from "./useFilm.ts";

interface WalkerProps extends CreatureProps {
  /** Walks for as long as it is on screen. Otherwise it takes a few steps, and a few more when touched. */
  isEndless?: boolean;
  /** Steps a second. */
  pace?: number;
}

/** Movement that starts by itself and goes on for longer than five seconds needs a stop button. */
const STROLL_SECONDS = 4.2;
const EASE_SECONDS = 0.5;

/** From standing, to walking, and back to standing. */
const strollVigour = (seconds: number) => Math.max(0, Math.min(1, seconds / EASE_SECONDS, (STROLL_SECONDS - seconds) / EASE_SECONDS));

function filmOf(art: CreatureArt, isEndless: boolean, pace: number): Draw {
  let animal: Animal | undefined;
  return (pen, { width, seconds }) => {
    animal ??= prepare(art);
    const scale = width / CREATURE_WIDTH;
    pen.scale(scale, scale);
    if (art.facesLeft) pen.transform(-1, 0, 0, 1, CREATURE_WIDTH, 0);
    paint(pen, animal, seconds * pace, isEndless ? 1 : strollVigour(seconds));
  };
}

function Walk({ seed, stamps, species, label, className, isEndless = false, pace = 0.8 }: WalkerProps) {
  const art = useMemo(() => drawCreature(seed, stamps, species), [seed, stamps, species]);
  const film = useMemo(() => filmOf(art, isEndless, pace), [art, isEndless, pace]);
  const canvas = useFilm(film, true, isEndless ? {} : { until: STROLL_SECONDS });
  return <canvas ref={canvas} className={`creature walker ${className ?? ""}`} width={CREATURE_WIDTH} height={CREATURE_HEIGHT} {...naming(art, label)} />;
}

/** The same animal as `Creature`, on its feet. */
export function Walker(props: WalkerProps) {
  const [strolls, setStrolls] = useState(0);
  if (useIsStill()) return <Creature {...props} />;
  if (props.isEndless) return <Walk {...props} />;
  return (
    // Touching it is a small surprise. It does nothing that a keyboard user would miss.
    <span className="walker-reach" onPointerEnter={() => setStrolls(strolls + 1)}>
      <Walk key={strolls} {...props} />
    </span>
  );
}
