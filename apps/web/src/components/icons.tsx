const PATHS = {
  home: "M4 11 12 4l8 7M6.5 9.5V20h11V9.5",
  events: "M5 6h14v14H5zM5 10h14M9 4v4M15 4v4",
  map: "M12 21c-4-5-6-8-6-11a6 6 0 0 1 12 0c0 3-2 6-6 11ZM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  play: "M6 8.5c0-2 12-2 12 0v7c0 2-12 2-12 0zM6 8.5c0 2 12 2 12 0M3 5l4 3.5M21 5l-4 3.5",
  pass: "M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h2v2h-2zM18 18h1v1h-1M18 14h1M14 19h1",
  pause: "M8.5 5v14M15.5 5v14",
  resume: "M8 5l11 7-11 7z",
  bell: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 21h4M12 3v2",
  close: "M6 6l12 12M18 6 6 18",
  replay: "M5 12a7 7 0 1 0 2.4-5.3M7.5 3v4h4",
  star: "m12 4 2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9z",
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20 20",
  locate: "M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM12 2.5V6M12 18v3.5M2.5 12H6M18 12h3.5M12 12v.01",
  compass: "M12 3l3.6 9L12 21l-3.6-9zM8.4 12h7.2",
  swap: "M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4",
  steps: "M10 6h10M10 12h10M10 18h10M4.5 6h1M4.5 12h1M4.5 18h1",
  voice: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11",
  hush: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5",
  "turn-on": "M12 21V4M6 10l6-6 6 6",
  "turn-left": "M17 21v-8a3 3 0 0 0-3-3H4.5M9.5 5l-5 5 5 5",
  "turn-right": "M7 21v-8a3 3 0 0 1 3-3h9.5M14.5 5l5 5-5 5",
  "bear-left": "M16 21v-5c0-2-.7-3.2-2-4.5L6.5 4.5M6.5 11.5v-7h7",
  "bear-right": "M8 21v-5c0-2 .7-3.2 2-4.5l7.5-7M17.5 11.5v-7h-7",
  "keep-left": "M13 21v-5L6 6M6 12V6h6M13 16l5-7",
  "keep-right": "M11 21v-5l7-10M18 12V6h-6M11 16 6 9",
  "turn-back": "M17 21V9.5a4.5 4.5 0 0 0-9 0V18M3.5 13.5 8 18l4.5-4.5",
} as const;

export type IconName = keyof typeof PATHS;

export const Icon = ({ name }: { name: IconName }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
