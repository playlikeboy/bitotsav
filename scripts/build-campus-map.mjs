// Turns an Overpass "out geom" dump of BIT Mesra into the compact vector map the
// app ships offline. Map data © OpenStreetMap contributors, ODbL 1.0.
//   node scripts/build-campus-map.mjs <overpass.json> packages/shared/src/campus.json
import fs from "node:fs";

const [, , input, output] = process.argv;
const { elements } = JSON.parse(fs.readFileSync(input, "utf8"));

const BOUNDS = { south: 23.4082, north: 23.4256, west: 85.4312, east: 85.4462 };
const METRES_PER_DEG_LAT = 110_760;
const METRES_PER_DEG_LON = 102_190; // at 23.417° N

const project = ({ lat, lon }) => [Math.round((lon - BOUNDS.west) * METRES_PER_DEG_LON), Math.round((BOUNDS.north - lat) * METRES_PER_DEG_LAT)];
const width = Math.round((BOUNDS.east - BOUNDS.west) * METRES_PER_DEG_LON);
const height = Math.round((BOUNDS.north - BOUNDS.south) * METRES_PER_DEG_LAT);
const isInside = ([x, y]) => x > -40 && y > -40 && x < width + 40 && y < height + 40;

const toPath = (points, close) =>
  points.reduce((d, [x, y], i) => {
    const prev = points[i - 1];
    if (prev && prev[0] === x && prev[1] === y) return d;
    return `${d}${i ? "L" : "M"}${x} ${y}`;
  }, "") + (close ? "Z" : "");

const centre = (points) => {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.round((Math.min(...xs) + Math.max(...xs)) / 2), Math.round((Math.min(...ys) + Math.max(...ys)) / 2)];
};

const layers = { water: [], green: [], pitch: [], buildings: [], roads: [], paths: [] };
const places = [];

for (const el of elements) {
  const tags = el.tags ?? {};
  const points = (el.geometry ?? (el.lat ? [el] : [])).map(project);
  if (!points.some(isInside)) continue;
  if (tags.name) places.push({ name: tags.name, at: centre(points) });
  if (el.type !== "way") continue;
  const isOpenGround = ["park", "recreation_ground", "pitch"].includes(tags.leisure ?? tags.landuse);
  if (tags.building) layers.buildings.push(toPath(points, true));
  else if (tags.highway) {
    const layer = ["residential", "service"].includes(tags.highway) ? "roads" : "paths";
    layers[layer].push(toPath(points, false));
  } else if (tags.natural === "water") layers.water.push(toPath(points, true));
  else if (tags.natural === "wood" || tags.leisure === "park") layers.green.push(toPath(points, true));
  else if (isOpenGround) layers.pitch.push(toPath(points, true));
}

const merged = Object.fromEntries(Object.entries(layers).map(([k, v]) => [k, v.join("")]));
fs.writeFileSync(output, `${JSON.stringify({ width, height, bounds: BOUNDS, layers: merged, places }, null, 1)}\n`);
console.log({ width, height, places: places.length, bytes: fs.statSync(output).size });
