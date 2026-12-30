import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { STAGES } from "./src/art/bloom.ts";

/** Large and rarely needed: the font of names in Devanagari, and the music of the opening. */
const FETCHED_LATER = /anek-devanagari|opening-.*\.mp3/;
const STATIC_FILES = ["/icon.svg", "/icon-192.png", "/badge.png", "/manifest.webmanifest"];

/**
 * Writes sw.js with the exact files of this build, so the whole app opens with no signal.
 * It reads the finished folder: Vite drops some chunks late, and one missing file in the
 * list would stop the whole service worker from installing.
 */
function serviceWorker(): Plugin {
  return {
    name: "bitotsav-service-worker",
    apply: "build",
    writeBundle({ dir }) {
      if (!dir) return;
      const assets = readdirSync(join(dir, "assets")).filter((name) => !FETCHED_LATER.test(name));
      const files = [...assets.map((name) => `/assets/${name}`), ...STATIC_FILES].sort();
      const template = readFileSync(new URL("./sw.template.js", import.meta.url), "utf8");
      const version = createHash("sha256")
        .update(files.join())
        .update(template)
        .update(readFileSync(join(dir, "index.html")))
        .digest("hex")
        .slice(0, 12);
      writeFileSync(join(dir, "sw.js"), template.replace("__VERSION__", version).replace("__FILES__", JSON.stringify(files)));
    },
  };
}

/** Puts a palash flower into index.html, so that something grows while the script is on its way. */
function bootFlower(): Plugin {
  const { petals, cup } = STAGES.bloom;
  const paths = petals.map(({ combed }, index) => `<path class="petal-${index + 1}" d="${combed}"/>`).join("");
  const flower = `<svg viewBox="-9 -10 116 111" class="bloom" aria-hidden="true">${paths}<path d="${cup}"/></svg>`;
  return { name: "bitotsav-boot-flower", transformIndexHtml: (html) => html.replace("<!--flower-->", flower) };
}

export default defineConfig({
  plugins: [react(), bootFlower(), serviceWorker()],
  // Inlined fonts and images would be blocked by the content security policy.
  build: { target: "es2022", assetsInlineLimit: 0 },
  server: { proxy: { "/api": { target: "http://localhost:4787", ws: true } } },
});
