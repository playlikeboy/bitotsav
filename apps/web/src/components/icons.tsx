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
  star: "m12 4 2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9z",
} as const;

export type IconName = keyof typeof PATHS;

export const Icon = ({ name }: { name: IconName }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
