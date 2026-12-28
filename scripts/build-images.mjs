// Draws every picture made from the logo: app icons, the link preview, posters and the download kit.
// Run after changing the artwork:
//   CHROMIUM_PATH=/path/to/chrome node scripts/build-images.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { bloom, fallen, herd, INITIAL_BOX, initial, LOCKUP_BOX, LOGO_BOX, logo, place, tree, WALLS } from "./artwork.mjs";

const OUT = new URL("../apps/web/public/", import.meta.url);
const BRAND = new URL("brand/", OUT);
const ANDROID = new URL("../apps/android/app/src/main/res/", import.meta.url);
const font = (name) => readFileSync(new URL(`../apps/web/src/fonts/${name}.woff2`, import.meta.url)).toString("base64");
const FONTS = `<style>@font-face{font-family:T;src:url(data:font/woff2;base64,${font("anek-theme")});font-weight:800;font-stretch:75% 100%}
  @font-face{font-family:A;src:url(data:font/woff2;base64,${font("anek-latin")});font-weight:100 800;font-stretch:75% 125%}</style>`;

const svg = ({ x = 0, y = 0, width, height }, drawing, wall) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}">${wall ? `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${wall}"/>` : ""}${drawing}</svg>`;

// Icons

const ICON = 512;
/** `inset` keeps the letter inside the part Android and iPhones never crop. */
const letter = (inset, paint, isPlain = false) => {
  const scale = (ICON - inset * 2) / INITIAL_BOX.height;
  const x = (ICON - INITIAL_BOX.width * scale) / 2 - INITIAL_BOX.x * scale;
  return place(x, inset - INITIAL_BOX.y * scale, scale, initial(paint, isPlain));
};
const square = { width: ICON, height: ICON };
const icon = (inset, isPlain) => svg(square, letter(inset, WALLS.palash, isPlain), WALLS.palash.wall);
const clear = (inset, paint = WALLS.palash, isPlain = false) => svg(square, letter(inset, paint, isPlain));

// Posters

const words = (x, y, size, colour, text, { family = "A", weight = 800, stretch = 78, anchor = "start" } = {}) =>
  `<text x="${x}" y="${y}" font-family="${family}" font-weight="${weight}" font-size="${size}" fill="${colour}" text-anchor="${anchor}" style="font-stretch:${stretch}%">${text}</text>`;

/** The dark ground: animals walk along its edge, petals lie on it, and the theme is written in it. */
const ground = (width, height, band, margin, paint) => {
  const top = height - band;
  const dark = paint === WALLS.night ? { ink: "#2a0d1c", wall: "#ff5a1f" } : { ink: "#fff6e6", wall: "#2a0d1c" };
  const size = band * 0.42;
  const petals = [0.12, 0.31, 0.62, 0.86].map((share, i) =>
    place(width * share, top - width * 0.022, width * 0.00052, fallen(i % 2 ? paint.petals[2] : paint.petals[0]), i % 2 ? 8 : -6),
  );
  return [
    `<rect y="${top}" width="${width}" height="${band}" fill="${dark.wall}"/>`,
    ...petals,
    words(margin, top + band * 0.6, size, dark.ink, "जंगल की आग", { family: "T" }),
    words(width - margin, top + band * 0.6, size * 0.62, dark.ink, "Jungle ki Aag", { anchor: "end" }),
  ].join("");
};

const portrait = ({ width, height, band, size, paint, top, seed }) => {
  const margin = width * 0.083;
  const scale = (width - margin * 2) / 700;
  const land = height - band;
  return svg(
    { width, height },
    [
      place(width / 2, land, 1, tree(size, paint, seed)),
      place(margin, top, scale, logo(paint, { hasPlace: true })),
      ground(width, height, band, margin, paint),
      // Two on each side, so nobody walks through the trunk.
      place(width * 0.03, land, 1, herd(width * 0.4, paint, ["elephant", "peacock"])),
      place(width * 0.57, land, 1, herd(width * 0.4, paint, ["bull", "deer"])),
    ].join(""),
    paint.wall,
  );
};

const post = portrait({ width: 1080, height: 1350, band: 170, size: 226, paint: WALLS.palash, top: 88, seed: "palash" });
const story = portrait({ width: 1080, height: 1920, band: 230, size: 338, paint: WALLS.night, top: 250, seed: "palash" });
const poster = portrait({ width: 1080, height: 1527, band: 190, size: 274, paint: WALLS.palash, top: 92, seed: "palash" });
const eventPost = svg(
  { width: 1080, height: 1350 },
  [
    place(90, 70, 0.62, logo(WALLS.palash)),
    `<rect x="60" y="270" width="960" height="790" fill="${WALLS.day.wall}"/>`,
    place(805, 1052, 1, tree(118, WALLS.day, "event", 3)),
    ground(1080, 1350, 130, 90, WALLS.palash),
    place(20, 1220, 1, herd(1040, WALLS.palash)),
  ].join(""),
  WALLS.palash.wall,
);
const wide = (width, height, size, logoShare) =>
  svg(
    { width, height },
    [
      place(width * 0.81, height - 62, 1, tree(size, WALLS.palash, "palash")),
      place(width * 0.05, height * 0.14, (width * logoShare) / 700, logo(WALLS.palash, { hasPlace: true })),
      `<rect y="${height - 62}" width="${width}" height="62" fill="${WALLS.palash.ink}"/>`,
      words(width * 0.05, height - 19, 40, "#fff6e6", "जंगल की आग", { family: "T" }),
      words(width * 0.05 + 230, height - 19, 36, "#fff6e6", "Jungle ki Aag"),
    ].join(""),
    WALLS.palash.wall,
  );

const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ["--no-sandbox", "--disable-gpu"] });
const page = await browser.newPage();
const show = async (drawing, width, height) => {
  await page.setViewportSize({ width, height });
  await page.setContent(`${FONTS}<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${drawing}`);
  await page.evaluate(() => Promise.all([...document.fonts].map((face) => face.load())));
};
const shoot = async (drawing, width, height, name, { isClear = false, folder = BRAND } = {}) => {
  await show(drawing, width, height);
  await page.screenshot({ path: fileURLToPath(new URL(name, folder)), omitBackground: isClear });
};

rmSync(BRAND, { recursive: true, force: true });
for (const folder of ["logo/", "flowers/"]) mkdirSync(new URL(folder, BRAND), { recursive: true });

writeFileSync(new URL("icon.svg", OUT), icon(34, true));
await shoot(icon(34), 192, 192, "icon-192.png", { folder: OUT });
await shoot(icon(34), 512, 512, "icon-512.png", { folder: OUT });
await shoot(icon(56), 180, 180, "icon-180.png", { folder: OUT });
await shoot(icon(108), 512, 512, "icon-maskable-512.png", { folder: OUT });
await shoot(wide(1200, 630, 158, 0.48), 1200, 630, "og.png", { folder: OUT });
const badge = clear(20, WALLS.white, true);
await shoot(badge, 96, 96, "badge.png", { isClear: true, folder: OUT });
await shoot(badge, 96, 96, "drawable-nodpi/badge.png", { isClear: true, folder: ANDROID });
await shoot(icon(34), 192, 192, "mipmap-xxxhdpi/ic_launcher.png", { folder: ANDROID });
await shoot(clear(140), 432, 432, "drawable-xxxhdpi/ic_foreground.png", { isClear: true, folder: ANDROID });
await shoot(clear(140, WALLS.white), 432, 432, "drawable-xxxhdpi/ic_monochrome.png", { isClear: true, folder: ANDROID });
await shoot(clear(110), 720, 720, "drawable-nodpi/splash.png", { isClear: true, folder: ANDROID });

for (const [name, paint] of Object.entries(WALLS)) {
  const versions = { "": [LOGO_BOX, {}], "-plain": [LOGO_BOX, { isPlain: true }], "-with-campus": [LOCKUP_BOX, { hasPlace: true }] };
  for (const [version, [box, options]] of Object.entries(versions)) {
    const drawing = svg(box, logo(paint, options));
    writeFileSync(new URL(`logo/bitotsav-2027-${name}${version}.svg`, BRAND), drawing);
    await shoot(drawing, 2226, Math.round((2226 * box.height) / box.width), `logo/bitotsav-2027-${name}${version}.png`, { isClear: true });
  }
}
for (const [index, stage] of ["bud", "bloom", "blaze"].entries()) {
  for (const wall of ["palash", "day", "night"]) {
    writeFileSync(new URL(`flowers/day-${index + 1}-${stage}-${wall}.svg`, BRAND), svg({ x: -9, y: -10, width: 116, height: 111 }, bloom(WALLS[wall], stage)));
  }
}
await shoot(post, 1080, 1350, "post.png");
await shoot(story, 1080, 1920, "story.png");
await shoot(eventPost, 1080, 1350, "event-post.png");
await shoot(icon(150), 1080, 1080, "profile.png");
await shoot(wide(1920, 640, 186, 0.5), 1920, 640, "banner.png");
await show(poster, 1123, 1588);
await page.pdf({ path: fileURLToPath(new URL("poster-a3.pdf", BRAND)), width: "297mm", height: "420mm", printBackground: true, pageRanges: "1" });
await shoot(poster, 1080, 1527, "poster.png");
await browser.close();

// The site offers a few pictures one by one. The logo and flower files are only in the kit.
execFileSync("zip", ["-qrX", "bitotsav-2027-kit.zip", "."], { cwd: fileURLToPath(BRAND) });
for (const folder of ["logo/", "flowers/", "poster.png"]) rmSync(new URL(folder, BRAND), { recursive: true });
