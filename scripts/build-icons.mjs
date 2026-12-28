// Draws the app icons and the link preview card. Run after changing the artwork:
//   CHROMIUM_PATH=/path/to/chrome node scripts/build-icons.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { drawCreature, SPECIES } from "../apps/web/src/art/creatures.ts";

const OUT = new URL("../apps/web/public/", import.meta.url);
const ANDROID = new URL("../apps/android/app/src/main/res/", import.meta.url);
const HALDI = "#f5b700";
const KALI = "#241510";
const font = readFileSync(new URL("../apps/web/src/fonts/wordmark.woff2", import.meta.url)).toString("base64");
const latin = readFileSync(new URL("../apps/web/src/fonts/anek-latin.woff2", import.meta.url)).toString("base64");

let count = 0;
const creature = (seed, species, ground = HALDI, ink = KALI) => {
  const art = drawCreature(seed, 8, species);
  const clip = `clip${count++}`;
  const [x, y] = art.eye;
  return `<g transform="${art.facesLeft ? "matrix(-1 0 0 1 240 0)" : ""}">
    <g fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">${art.limbs.map(({ d, width }) => `<path d="${d}" stroke-width="${width}"/>`).join("")}</g>
    <path d="${art.body}" fill="${ink}"/><clipPath id="${clip}"><path d="${art.body}"/></clipPath>
    <path d="${art.lines}" clip-path="url(#${clip})" fill="none" stroke="${ground}" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="${x}" cy="${y}" r="5" fill="${ground}"/><circle cx="${x}" cy="${y}" r="2.2" fill="${ink}"/></g>`;
};

const ICON_SEED = "bitotsav-3";
const place = (inset, drawing) => `<g transform="translate(${inset} ${256 - ((512 - inset * 2) / 240) * 95}) scale(${(512 - inset * 2) / 240})">${drawing}</g>`;
/** `inset` keeps the drawing inside the safe zone that Android crops to. */
const icon = (inset) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${HALDI}"/>
  ${place(inset, creature(ICON_SEED, "elephant"))}</svg>`;
/** Android lays these over its own background. It crops the icon to the middle two thirds. */
const clear = (inset, ground = HALDI) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${place(inset, creature(ICON_SEED, "elephant", ground))}</svg>`;

const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><g transform="translate(4 14) scale(.37)">${creature(ICON_SEED, "elephant", "transparent", "#fff")}</g></svg>`;

const card = `<style>@font-face{font-family:W;src:url(data:font/woff2;base64,${font})}@font-face{font-family:A;src:url(data:font/woff2;base64,${latin});font-weight:100 800;font-stretch:75% 125%}
  body{margin:0;width:1200px;height:630px;background:${HALDI};color:${KALI};overflow:hidden;position:relative}
  h1{font:800 300px/1.25 W;margin:0;padding:6px 0 0 52px;letter-spacing:-.02em;white-space:nowrap}
  p{font:650 34px/1.2 A;margin:0;position:absolute;left:62px;top:372px}
  div{display:grid;grid-template-columns:repeat(6,1fr);gap:22px;position:absolute;inset:auto 40px 6px}</style>
  <h1>बिटोत्सव</h1><p>The cultural fest of BIT Mesra, Ranchi</p>
  <div>${SPECIES.map((name) => `<svg viewBox="0 0 240 180">${creature(`home-${name}`, name)}</svg>`).join("")}</div>`;

const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ["--no-sandbox", "--disable-gpu"] });
const page = await browser.newPage();
const shoot = async (html, width, height, name, isClear = false, folder = OUT) => {
  await page.setViewportSize({ width, height });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: new URL(name, folder).pathname, omitBackground: isClear });
};
const full = (svg) => `<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`;

writeFileSync(new URL("icon.svg", OUT), icon(28));
await shoot(full(icon(28)), 192, 192, "icon-192.png");
await shoot(full(icon(28)), 512, 512, "icon-512.png");
await shoot(full(icon(44)), 180, 180, "icon-180.png");
await shoot(full(icon(92)), 512, 512, "icon-maskable-512.png");
await shoot(full(badge), 96, 96, "badge.png", true);
await shoot(full(badge), 96, 96, "drawable-nodpi/badge.png", true, ANDROID);
await shoot(full(icon(28)), 192, 192, "mipmap-xxxhdpi/ic_launcher.png", false, ANDROID);
await shoot(full(clear(120)), 432, 432, "drawable-xxxhdpi/ic_foreground.png", true, ANDROID);
await shoot(full(clear(120, "transparent")), 432, 432, "drawable-xxxhdpi/ic_monochrome.png", true, ANDROID);
await shoot(full(clear(60)), 720, 720, "drawable-nodpi/splash.png", true, ANDROID);
await shoot(card, 1200, 630, "og.png");
await browser.close();
