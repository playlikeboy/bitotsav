import { useId, useMemo } from "react";
import { CREATURE_HEIGHT, CREATURE_WIDTH, drawCreature, type Species } from "./creatures.ts";

interface CreatureProps {
  seed: string;
  stamps?: number;
  species?: Species;
  /** Say what it is when it carries meaning. Leave out when it is decoration. */
  label?: string;
  className?: string;
}

/** Drawn in `currentColor`, with comb lines in `--ground`, the colour of the wall behind it. */
export function Creature({ seed, stamps, species, label, className }: CreatureProps) {
  const clip = useId();
  const art = useMemo(() => drawCreature(seed, stamps, species), [seed, stamps, species]);
  const [eyeX, eyeY] = art.eye;
  const naming = label ? { role: "img", "aria-label": `${art.species}, ${label}` } : { "aria-hidden": true };
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: `naming` gives it a label or hides it
    <svg className={`creature ${className ?? ""}`} viewBox={`0 0 ${CREATURE_WIDTH} ${CREATURE_HEIGHT}`} {...naming}>
      <g transform={art.facesLeft ? `matrix(-1 0 0 1 ${CREATURE_WIDTH} 0)` : undefined}>
        {art.limbs.map(({ d, width }) => (
          <path key={d} d={d} strokeWidth={width} className="creature-limb" />
        ))}
        <path d={art.body} fill="currentColor" />
        <clipPath id={clip}>
          <path d={art.body} />
        </clipPath>
        <path d={art.lines} clipPath={`url(#${clip})`} className="creature-lines" />
        <circle cx={eyeX} cy={eyeY} r={5} className="creature-eye" />
        <circle cx={eyeX} cy={eyeY} r={2.2} fill="currentColor" />
      </g>
    </svg>
  );
}
