import { useSyncExternalStore } from "react";

export const THEMES = ["phone", "day", "night"] as const;
export type Theme = (typeof THEMES)[number];

const KEY = "theme";
/** Colours of the phone's own bar above the page. */
const DAY_BAR = "#ff5a1f";
const NIGHT_BAR = "#210b17";
const isTheme = (value: unknown): value is Theme => THEMES.includes(value as Theme);
const phoneIsDark = matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    return isTheme(saved) ? saved : "phone";
  } catch {
    return "phone";
  }
}

let theme = readTheme();

const paint = () => {
  const isNight = theme === "phone" ? phoneIsDark.matches : theme === "night";
  document.documentElement.dataset.theme = isNight ? "night" : "day";
  document.querySelector("meta[name=theme-color]")?.setAttribute("content", isNight ? NIGHT_BAR : DAY_BAR);
};

/** Colours the page before anything is drawn, and again when the phone switches at sunset. */
export function startTheme(): void {
  paint();
  phoneIsDark.addEventListener("change", paint);
}

function setTheme(next: Theme): void {
  theme = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Kept for this visit only.
  }
  paint();
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useTheme(): readonly [Theme, (next: Theme) => void] {
  return [useSyncExternalStore(subscribe, () => theme), setTheme];
}
