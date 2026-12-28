import type { CSSProperties } from "react";
import { LEFT_PETALS, type Petal, RIGHT_PETALS, WORD, YEAR } from "./logo.ts";

/** Where each flower leaves the line on top of the letters. Petals grow from there. */
const LEFT_CUP = [28.5, 116] as const;
const RIGHT_CUP = [325.3, 116] as const;

interface FlowerProps {
  petals: readonly Petal[];
  cup: readonly [number, number];
  /** Colour of the back petal, from 1 (lightest) to 3. */
  tone: number;
  isCombed: boolean;
}

const Flower = ({ petals, cup: [x, y], tone, isCombed }: FlowerProps) => (
  <g transform={`translate(${x} ${y})`}>
    {petals.map((petal, index) => (
      <g key={petal.plain} className="petal-grow" style={{ "--turn": index + tone } as CSSProperties}>
        <path transform={`translate(${-x} ${-y})`} d={isCombed ? petal.combed : petal.plain} className={`petal-${index + tone}`} />
      </g>
    ))}
  </g>
);

interface LogoProps {
  hasYear?: boolean;
  /** Comb lines fill in below about 160 pixels wide, so small logos go without. */
  isCombed?: boolean;
  className?: string;
}

/** Decoration for screen readers. Put the name next to it as text. */
export const Logo = ({ hasYear = false, isCombed = false, className = "" }: LogoProps) => (
  <svg viewBox="-4 -31 712 285" className={`logo ${className}`} aria-hidden="true">
    <Flower petals={LEFT_PETALS} cup={LEFT_CUP} tone={1} isCombed={isCombed} />
    <Flower petals={RIGHT_PETALS} cup={RIGHT_CUP} tone={2} isCombed={isCombed} />
    <path d={WORD} />
    {hasYear && <path d={YEAR} />}
  </svg>
);
