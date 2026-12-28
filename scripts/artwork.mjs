// The drawings that icons, posters and downloads are made from, as SVG text.
import { FALLEN, STAGES } from "../apps/web/src/art/bloom.ts";
import { drawCreature, SPECIES, seeded } from "../apps/web/src/art/creatures.ts";
import { LEFT_PETALS, RIGHT_PETALS, WORD, YEAR } from "../apps/web/src/art/logo.ts";
import { FIRST_LETTER, LATIN_NAME, PLACE } from "./lockup.ts";

/** Each wall has its own paint for letters and petals, the same as in base.css. */
export const WALLS = {
  palash: { wall: "#ff5a1f", ink: "#2a0d1c", petals: ["#ffc61a", "#ffe39a", "#fff6e6"] },
  day: { wall: "#eef4f6", ink: "#2a0d1c", petals: ["#ffc61a", "#ff8a1f", "#f04e12"] },
  night: { wall: "#2a0d1c", ink: "#f7efe6", petals: ["#ffc61a", "#ff8a1f", "#ff5a1f"] },
  dark: { wall: "#ffffff", ink: "#2a0d1c", petals: ["#2a0d1c", "#2a0d1c", "#2a0d1c"] },
  white: { wall: "#2a0d1c", ink: "#ffffff", petals: ["#ffffff", "#ffffff", "#ffffff"] },
};

const fill = (d, colour) => `<path d="${d}" fill="${colour}"/>`;
const petal = ({ combed, plain }, colour, isPlain) => fill(isPlain ? plain : combed, colour);
export const place = (x, y, scale, drawing, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${drawing}</g>`;

/** The space a logo takes up. `hasPlace` adds the line with the Latin name and the campus. */
export const LOGO_BOX = { x: -34, y: -31, width: 742, height: 285 };
export const LOCKUP_BOX = { ...LOGO_BOX, height: 340 };

export const logo = ({ ink, petals }, { hasYear = true, hasPlace = false, isPlain = false } = {}) =>
  [
    ...LEFT_PETALS.map((shape, i) => petal(shape, petals[i], isPlain)),
    ...RIGHT_PETALS.map((shape, i) => petal(shape, petals[i + 1], isPlain)),
    fill(WORD, ink),
    hasYear ? fill(YEAR, ink) : "",
    hasPlace ? fill(LATIN_NAME + PLACE, ink) : "",
  ].join("");

/** The first letter of the logo, for icons. */
export const INITIAL_BOX = { x: -34, y: -31, width: 230, height: 283 };
export const initial = ({ ink, petals }, isPlain = false) => LEFT_PETALS.map((shape, i) => petal(shape, petals[i], isPlain)).join("") + fill(FIRST_LETTER, ink);

const TONES = { bud: [1, 2], bloom: [0, 1, 2], blaze: [0, 1, 1, 2, 2] };
/** Drawn in a box of 116 by 111, with the foot of the stalk at (50, 100). */
export const bloom = ({ ink, petals }, stage) => STAGES[stage].petals.map((shape, i) => petal(shape, petals[TONES[stage][i]])).join("") + fill(STAGES[stage].cup, ink);

export const fallen = (colour) => petal(FALLEN, colour);

let clips = 0;
export const creature = (seed, species, ground, ink) => {
  const art = drawCreature(seed, 8, species);
  const clip = `clip${clips++}`;
  const [x, y] = art.eye;
  return `<g transform="${art.facesLeft ? "matrix(-1 0 0 1 240 0)" : ""}">
    <g fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">${art.limbs.map(({ d, width }) => `<path d="${d}" stroke-width="${width}"/>`).join("")}</g>
    <path d="${art.body}" fill="${ink}"/><clipPath id="${clip}"><path d="${art.body}"/></clipPath>
    <path d="${art.lines}" clip-path="url(#${clip})" fill="none" stroke="${ground}" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="${x}" cy="${y}" r="5" fill="${ground}"/><circle cx="${x}" cy="${y}" r="2.2" fill="${ink}"/></g>`;
};

/** The six animals in a row, filling `width`, with their feet on the line y = 0. */
export const herd = (width, { wall, ink }, animals = SPECIES) => {
  const step = width / animals.length;
  const scale = (step * 0.88) / 240;
  return animals.map((species, i) => place(i * step + step * 0.06, -168 * scale, scale, creature(`home-${species}`, species, wall, ink))).join("");
};

const RADIANS = Math.PI / 180;
const at = (x, y, angle, length) => [x + Math.cos(angle * RADIANS) * length, y + Math.sin(angle * RADIANS) * length];
const point = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** A flower on the end of a twig. The wall colour under it hides whatever it covers. */
const flowerAt = ([x, y], angle, scale, stage, paint) => {
  const { petals, cup } = STAGES[stage];
  const behind = `<path d="${petals.map(({ plain }) => plain).join("")}${cup}" fill="${paint.wall}" stroke="${paint.wall}" stroke-width="3"/>`;
  return `<g transform="translate(${point([x, y])}) rotate(${((angle + 90) * 0.55).toFixed(1)}) scale(${scale.toFixed(2)}) translate(-50 -94)">${behind}${bloom(paint, stage)}</g>`;
};

/** A bare palash in full flower, standing on (0, 0) and about 2.7 times as tall as `size`. */
export function tree(size, paint, seed = "palash", depth = 4) {
  const random = seeded(seed);
  const wood = [];
  const grain = [];
  const flowers = [];
  const flower = (end, angle, least) => {
    const stage = ["bloom", "blaze", "blaze", "bloom", "bud"][Math.floor(random() * 5)];
    flowers.push({ y: end[1], art: flowerAt(end, angle, (size / 300) * (least + random() * 0.5), stage, paint) });
  };
  const grow = (start, angle, length, width, left) => {
    const end = at(...start, angle, length);
    const middle = at(...start, angle + (random() - 0.5) * 26, length * 0.55);
    const line = `M${point(start)}Q${point(middle)} ${point(end)}`;
    wood.push(`<path d="${line}" stroke-width="${width.toFixed(1)}"/>`);
    if (width > size * 0.05)
      grain.push(`<path d="${line}" stroke-width="${(width * 0.42).toFixed(1)}" stroke-dasharray="${(size * 0.014).toFixed(1)} ${(size * 0.03).toFixed(1)}"/>`);
    if (left === 0) return flower(end, angle, 0.95);
    if (left === 1) flower(at(...end, angle, -length * 0.3), angle + (random() - 0.5) * 60, 0.7);
    const spread = 21 + random() * 9;
    const turns = left > depth - 2 ? [-spread * 1.5, spread * 0.1, spread * 1.5] : [-spread, spread];
    for (const turn of turns)
      grow(end, Math.max(-172, Math.min(-8, angle + turn)), size * 0.68 * 0.78 ** (depth - left) * (0.9 + random() * 0.2), width * 0.62, left - 1);
  };
  grow([0, size * 0.06], -90, size * 0.66, size * 0.2, depth);
  const behindFirst = flowers.toSorted((a, b) => a.y - b.y).map(({ art }) => art);
  return `<g fill="none" stroke="${paint.ink}" stroke-linecap="round">${wood.join("")}</g><g fill="none" stroke="${paint.wall}">${grain.join("")}</g>${behindFirst.join("")}`;
}
