import { drawCreature, SPECIES, type Species } from "./creatures.ts";
import { type Animal, prepare } from "./gait.ts";

export const herdSeed = (species: Species): string => `home-${species}`;

let herd: readonly Animal[] | undefined;

/** The six animals of the wall. The opening and the page share them, so they are worked out once. */
export function theHerd(): readonly Animal[] {
  herd ??= SPECIES.map((species) => prepare(drawCreature(herdSeed(species), undefined, species)));
  return herd;
}
