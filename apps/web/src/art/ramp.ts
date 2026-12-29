/** 0 before `from`, 1 after `to`, and a soft ramp between. */
export const ramp = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export const mix = (from: number, to: number, share: number): number => from + (to - from) * share;
