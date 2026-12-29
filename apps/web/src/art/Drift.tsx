import { type DriftColours, drawShower, shower } from "../film/drift.ts";
import { type Draw, useFilm } from "./useFilm.ts";

const PIECES = shower("wall", 26, ["cotton", "petal", "leaf", "cotton", "petal"]);
const COLOURS: DriftColours = { petals: ["#ffe9cc", "#ffc61a", "#d93a0c"], leaves: ["#c23a10", "#d9480f"], cotton: "#fff3dc" };
/** A narrow screen gets fewer pieces, or it would be a storm. */
const PIXELS_FOR_ONE = 34;

const drawDrift: Draw = (pen, frame) => drawShower(pen, PIECES.slice(0, Math.max(10, Math.round(frame.width / PIXELS_FOR_ONE))), frame, COLOURS);

/** Petals, sal leaves and silk-cotton fluff coming down in front of the wall, behind the words. */
export function Drift({ isFalling }: { isFalling: boolean }) {
  const canvas = useFilm(drawDrift, isFalling, { sharpness: 1.5 });
  return <canvas ref={canvas} className="wall-drift" aria-hidden="true" />;
}
