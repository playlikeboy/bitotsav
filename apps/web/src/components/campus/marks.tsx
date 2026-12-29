import { CAMPUS } from "@bitotsav/shared";
import { memo } from "react";
import type { Point } from "./camera.ts";
import { LABEL_OFFSET, type Pin } from "./labels.ts";

const { layers } = CAMPUS;

/** The drawing never changes, so panning only moves the viewBox. */
export const Ground = memo(() => (
  <g>
    <rect x={-4000} y={-4000} width={10_000} height={10_000} className="map-land" />
    <path d={layers.green} className="map-green" />
    <path d={layers.pitch} className="map-pitch" />
    <path d={layers.water} className="map-water" />
    <path d={layers.paths} className="map-path" />
    <path d={layers.roads} className="map-road" />
    <path d={layers.buildings} className="map-building" />
  </g>
));

const SIGNS: Record<Pin["kind"], string> = {
  venue: "M-3.5-4.5v9M-3.5-4.5l8 3-8 3",
  food: "M-4-3.5h7v4a3.5 3.5 0 0 1-7 0zM3-2.5h1.6v2.6H3",
  help: "M0-4.5v9M-4.5 0h9",
  hostel: "M-4 4V-1l4-3.5L4-1v5z",
  landmark: "M0-4.5 4.5 0 0 4.5-4.5 0z",
  guess: "M0-4v5M0 3.5v.1",
  answer: "M-4 0l3 3 5-6",
};

interface PinMarkProps {
  pin: Pin;
  isOn: boolean;
  hasLabel: boolean;
  /** Metres to a pixel. Pins keep their size on the screen. */
  unit: number;
  bearing: number;
}

export const PinMark = ({ pin, isOn, hasLabel, unit, bearing }: PinMarkProps) => (
  <g data-pin={pin.id} transform={`translate(${pin.at[0]} ${pin.at[1]}) rotate(${bearing}) scale(${unit})`} className={`pin pin-${pin.kind} ${isOn ? "pin-on" : ""}`}>
    <circle r={18} className="pin-touch" />
    <circle r={isOn ? 13 : 9} className="pin-dot" />
    <path d={SIGNS[pin.kind]} className="pin-sign" />
    {hasLabel && (
      <text x={LABEL_OFFSET} y={5}>
        {pin.label}
      </text>
    )}
  </g>
);

export interface You {
  at: Point;
  /** The phone is this many metres from the spot, or closer. */
  accuracy?: number;
  /** The way someone is walking, in degrees, when the phone knows it. */
  heading?: number | null;
}

const RING_PIXELS = 16;

/** Moves with a CSS transform, so the dot slides from one reading to the next. */
export const YouMark = ({ you: { at, accuracy = 0, heading = null }, unit }: { you: You; unit: number }) => (
  <g className="map-you" style={{ transform: `translate(${at[0]}px, ${at[1]}px)` }}>
    {accuracy / unit > RING_PIXELS && <circle r={accuracy} className="map-you-sure" />}
    <g transform={`scale(${unit})`}>
      {heading !== null && <path d="M-10-13 0-29 10-13A16 16 0 0 0-10-13Z" transform={`rotate(${heading})`} className="map-you-way" />}
      <circle r={13} className="map-you-halo" />
      <circle r={8} className="map-you-dot" />
    </g>
  </g>
);
