/*
 * Pass codes depend on the time, and phone clocks can be minutes wrong. Every reply tells
 * us the server's time, and the difference is remembered for when there is no signal.
 */
const KEY = "clock-offset";

const readOffset = () => {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
};

let offset = readOffset();

export function noteServerTime(header: string | null): void {
  const at = Date.parse(header ?? "");
  if (Number.isNaN(at)) return;
  offset = at - Date.now();
  try {
    localStorage.setItem(KEY, String(offset));
  } catch {
    // Remembered for this visit only.
  }
}

export const serverNow = (): number => Date.now() + offset;
