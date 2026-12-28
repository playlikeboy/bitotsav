import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** Large and rarely needed: the browser fetches it only when a page shows Devanagari text. */
const FETCHED_LATER = /anek-devanagari/;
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

export default defineConfig({
  plugins: [react(), serviceWorker()],
  // Inlined fonts and images would be blocked by the content security policy.
  build: { target: "es2022", assetsInlineLimit: 0 },
  server: { proxy: { "/api": { target: "http://localhost:4787", ws: true } } },
});
