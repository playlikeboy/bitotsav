import type { CSSProperties } from "react";

/** Where each lamp hangs, in percent of the stage, and how far its light leans, in degrees. */
const LAMPS = [
  { at: 6, lean: -30 },
  { at: 23, lean: 12 },
  { at: 40, lean: -14 },
  { at: 60, lean: 14 },
  { at: 77, lean: -12 },
  { at: 94, lean: 30 },
] as const;

/** The lights. Each beam is a cone of comb lines, and they come on one after the other. */
export const Rig = () => (
  <div className="rig" aria-hidden="true">
    {LAMPS.map(({ at, lean }, index) => (
      <span key={at} className="beam" style={{ "--at": `${at}%`, "--lean": `${lean}deg`, "--turn": index % 2 ? 1 : -1, "--n": index } as CSSProperties}>
        <svg viewBox="0 0 300 900" preserveAspectRatio="none" aria-hidden="true">
          <path d="M142 0h16l142 900H0z" className="beam-light" />
          <path d="M145 0 40 900M148 0 95 900M150 0V900M152 0 205 900M155 0 260 900" className="beam-comb" />
        </svg>
      </span>
    ))}
    <svg className="truss" aria-hidden="true">
      <defs>
        <pattern id="truss" width="36" height="24" patternUnits="userSpaceOnUse">
          <path d="M0 2.5h36M0 21.5h36M0 21.5l18-19 18 19" />
        </pattern>
      </defs>
      <rect width="100%" height="24" fill="url(#truss)" />
    </svg>
    {LAMPS.map(({ at }) => (
      <svg key={at} viewBox="0 0 40 44" className="lamp" style={{ left: `${at}%` }} aria-hidden="true">
        <path d="M17 0h6v8h9l5 28H3L8 8h9z" />
        <path d="M4 40h32" className="lamp-glass" />
      </svg>
    ))}
  </div>
);

/** Four boxes with a cone in each. They only fit beside the screen when it is wide. */
export const Tower = () => (
  <svg viewBox="0 0 120 400" className="tower" aria-hidden="true">
    {[0, 1, 2, 3].map((box) => (
      <g key={box} transform={`translate(0 ${box * 100})`}>
        <path d="M2 2h116v96H2z" />
        <circle cx="60" cy="50" r="37" className="tower-cone" />
        <circle cx="60" cy="50" r="26" className="tower-cone" />
        <circle cx="60" cy="50" r="12" className="tower-dust" />
      </g>
    ))}
  </svg>
);
