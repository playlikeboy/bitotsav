import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { startTheme } from "./lib/theme.ts";
import "./styles/base.css";
import "./styles/parts.css";
import "./styles/shell.css";
import "./styles/motion.css";

startTheme();

const RELOAD_GAP_MS = 30_000;
// A new version replaced the file this page wanted. Loading again picks it up, once.
addEventListener("vite:preloadError", () => {
  // With no signal the file is out of reach either way, and loading again could lose the page.
  if (!navigator.onLine) return;
  const last = Number(sessionStorage.getItem("reloaded-at") ?? 0);
  if (Date.now() - last < RELOAD_GAP_MS) return;
  sessionStorage.setItem("reloaded-at", String(Date.now()));
  location.reload();
});

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Without it the app still works, only not offline.
    });
  });
}

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
