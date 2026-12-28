import type { CSSProperties } from "react";
import { FALLEN, STAGES, type Stage } from "./bloom.ts";

export interface FestDay {
  stage: Stage;
  hindi: string;
  name: string;
  means: string;
}

/** The fest opens like a palash flower, one stage a day. */
export const FEST_DAYS: readonly FestDay[] = [
  { stage: "bud", hindi: "कली", name: "Kali", means: "the bud" },
  { stage: "bloom", hindi: "फूल", name: "Phool", means: "the flower" },
  { stage: "blaze", hindi: "आग", name: "Aag", means: "the blaze" },
];

const TONES: Record<Stage, readonly number[]> = { bud: [2, 3], bloom: [1, 2, 3], blaze: [1, 2, 2, 3, 3] };

export function Bloom({ stage, isCombed = false, className = "" }: { stage: Stage; isCombed?: boolean; className?: string }) {
  const { petals, cup } = STAGES[stage];
  return (
    <svg viewBox="-9 -10 116 111" className={`bloom ${className}`} aria-hidden="true">
      {petals.map((petal, index) => (
        <path key={petal.plain} d={isCombed ? petal.combed : petal.plain} className={`petal-${TONES[stage][index]}`} />
      ))}
      <path d={cup} />
    </svg>
  );
}

/** Where each petal comes to rest: left edge in percent, turn in degrees, size in rem, colour. */
const RESTING = [
  [2, 8, 2.6, "pale"],
  [18, -172, 2, "deep"],
  [35, 14, 2.4, "deep"],
  [50, 176, 2.1, "pale"],
  [67, -8, 2.5, "deep"],
  [84, 168, 2, "pale"],
  [95, 10, 2.2, "deep"],
] as const;

/** Petals that drift down once and stay on the ground. */
export const FallenPetals = () => (
  <div className="fallen" aria-hidden="true">
    {RESTING.map(([left, turn, size, tone], index) => (
      <svg
        key={left}
        aria-hidden="true"
        viewBox="0 0 100 48"
        className={tone}
        style={{ left: `${left}%`, width: `${size}rem`, "--rest": `${turn}deg`, "--turn": index } as CSSProperties}
      >
        <path d={FALLEN.combed} />
      </svg>
    ))}
  </div>
);
