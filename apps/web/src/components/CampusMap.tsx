import { CAMPUS, type Place } from "@bitotsav/shared";
import { type KeyboardEvent, memo, type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import "../styles/map.css";

type Point = readonly [number, number];

export interface Pin {
  id: string;
  at: Point;
  label: string;
  kind: Place["kind"] | "guess" | "answer";
}

interface CampusMapProps {
  label: string;
  pins: readonly Pin[];
  selectedId?: string | null | undefined;
  you?: Point | null;
  /** Moves the map here whenever the value changes. */
  focus?: Point | null | undefined;
  onSelect?: (id: string) => void;
  /** Tap anywhere to choose a spot. Enter chooses the middle of the map. */
  onPick?: (at: [number, number]) => void;
  children?: ReactNode;
}

interface View {
  x: number;
  y: number;
  /** Metres across the screen. */
  span: number;
}

const { width: WIDTH, height: HEIGHT, layers } = CAMPUS;
const MIN_SPAN = 160;
const MAX_SPAN = Math.max(WIDTH, HEIGHT) * 1.25;
const FOCUS_SPAN = 480;
const TAP_SLOP = 8;
const LABEL_HEIGHT = 18;
const LETTER_WIDTH = 7.2;
const PIN_LABEL_OFFSET = 14;
const PIN_RADIUS = 9;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const settle = ({ x, y, span }: View): View => ({ x: clamp(x, 0, WIDTH), y: clamp(y, 0, HEIGHT), span: clamp(span, MIN_SPAN, MAX_SPAN) });

/** The drawing never changes, so panning only moves the viewBox. */
const Ground = memo(() => (
  <g>
    <rect x={-4000} y={-4000} width={10_000} height={10_000} className="map-land" />
    <path d={layers.green} className="map-green" />
    <path d={layers.pitch} className="map-pitch" />
    <path d={layers.water} className="map-water" />
    <path d={layers.paths} className="map-path" />
    <path d={layers.roads} className="map-road" />
    <path d={layers.buildings} className="map-building" />
  </g>
));

const SIGNS: Record<Pin["kind"], string> = {
  venue: "M-3.5-4.5v9M-3.5-4.5l8 3-8 3",
  food: "M-4-3.5h7v4a3.5 3.5 0 0 1-7 0zM3-2.5h1.6v2.6H3",
  help: "M0-4.5v9M-4.5 0h9",
  hostel: "M-4 4V-1l4-3.5L4-1v5z",
  landmark: "M0-4.5 4.5 0 0 4.5-4.5 0z",
  guess: "M0-4v5M0 3.5v.1",
  answer: "M-4 0l3 3 5-6",
};
const ORDER: readonly Pin["kind"][] = ["answer", "guess", "venue", "food", "help", "landmark", "hostel"];

/** Labels are placed most important first, and one that would cover another label or pin waits for a closer zoom. */
function visibleLabels(pins: readonly Pin[], unit: number, selectedId: string | null | undefined): Set<string> {
  const placed: { left: number; right: number; y: number }[] = [];
  const dots = pins.map((pin) => ({ id: pin.id, x: pin.at[0] / unit, y: pin.at[1] / unit }));
  const rank = (pin: Pin) => (pin.id === selectedId ? -1 : ORDER.indexOf(pin.kind));
  const shown = pins
    .toSorted((a, b) => rank(a) - rank(b))
    .filter((pin) => {
      const left = pin.at[0] / unit + PIN_LABEL_OFFSET;
      const box = { left: left - 24, right: left + pin.label.length * LETTER_WIDTH, y: pin.at[1] / unit };
      const isClearOfLabels = placed.every((other) => Math.abs(other.y - box.y) > LABEL_HEIGHT || other.right < box.left || other.left > box.right);
      const isClearOfPins = dots.every(
        (dot) => dot.id === pin.id || Math.abs(dot.y - box.y) > LABEL_HEIGHT || dot.x < left - PIN_RADIUS || dot.x > box.right + PIN_RADIUS,
      );
      const isFree = pin.id === selectedId || (isClearOfLabels && isClearOfPins);
      if (isFree) placed.push(box);
      return isFree;
    });
  return new Set(shown.map((pin) => pin.id));
}

function useSize() {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ width: 360, height: 480 });
  useEffect(() => {
    if (!ref.current) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return { ref, size };
}

export function CampusMap({ label, pins, selectedId, you, focus, onSelect, onPick, children }: CampusMapProps) {
  const { ref, size } = useSize();
  const [view, setView] = useState<View>({ x: WIDTH / 2, y: HEIGHT / 2, span: MAX_SPAN });
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef({ moved: 0, target: null as Element | null });

  const whole = Math.max(WIDTH, (HEIGHT * size.width) / size.height) * 1.06;
  const [isTouched, setIsTouched] = useState(false);
  const current = isTouched ? view : { x: WIDTH / 2, y: HEIGHT / 2, span: whole };
  const unit = current.span / size.width;
  const tall = unit * size.height;

  const change = (next: View) => {
    setIsTouched(true);
    setView(settle(next));
  };

  const [focusX, focusY] = focus ?? [];
  useEffect(() => {
    if (focusX === undefined || focusY === undefined) return;
    setIsTouched(true);
    setView((now) => settle({ x: focusX, y: focusY, span: Math.min(now.span, FOCUS_SPAN) }));
  }, [focusX, focusY]);

  const toMap = (clientX: number, clientY: number): [number, number] => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return [current.x, current.y];
    return [current.x + (clientX - box.left - box.width / 2) * unit, current.y + (clientY - box.top - box.height / 2) * unit];
  };

  /** Zooms while keeping the spot under the finger or cursor still. */
  const zoomAt = (factor: number, [x, y]: Point = [current.x, current.y]) => {
    const span = clamp(current.span * factor, MIN_SPAN, MAX_SPAN);
    const ratio = span / current.span;
    change({ x: x + (current.x - x) * ratio, y: y + (current.y - y) * ratio, span });
  };

  const zoomRef = useRef(zoomAt);
  const toMapRef = useRef(toMap);
  useEffect(() => {
    zoomRef.current = zoomAt;
    toMapRef.current = toMap;
  });
  useEffect(() => {
    const svg = ref.current;
    // React attaches wheel listeners as passive, which cannot stop the page scrolling.
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomRef.current(Math.exp(event.deltaY * 0.0016), toMapRef.current(event.clientX, event.clientY));
    };
    svg?.addEventListener("wheel", onWheel, { passive: false });
    return () => svg?.removeEventListener("wheel", onWheel);
  }, [ref]);

  const onDown = (event: PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    if (!pointers.current.size) gesture.current = { moved: 0, target: event.target as Element };
    pointers.current.set(event.pointerId, [event.clientX, event.clientY]);
  };

  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const before = pointers.current.get(event.pointerId);
    if (!before) return;
    const after: Point = [event.clientX, event.clientY];
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, after);
    gesture.current.moved += Math.hypot(after[0] - before[0], after[1] - before[1]);
    if (gesture.current.moved < TAP_SLOP) return;
    if (other) {
      const spread = (point: Point) => Math.max(1, Math.hypot(point[0] - other[0], point[1] - other[1]));
      zoomAt(spread(before) / spread(after), toMap((after[0] + other[0]) / 2, (after[1] + other[1]) / 2));
    } else change({ ...current, x: current.x - (after[0] - before[0]) * unit, y: current.y - (after[1] - before[1]) * unit });
  };

  const onUp = (event: PointerEvent<SVGSVGElement>) => {
    const isTap = pointers.current.size === 1 && gesture.current.moved < TAP_SLOP;
    pointers.current.delete(event.pointerId);
    if (!isTap || event.type === "pointercancel") return;
    const pinId = gesture.current.target?.closest("[data-pin]")?.getAttribute("data-pin");
    if (pinId && onSelect) onSelect(pinId);
    else if (onPick) {
      const [x, y] = toMap(event.clientX, event.clientY);
      onPick([Math.round(clamp(x, 0, WIDTH)), Math.round(clamp(y, 0, HEIGHT))]);
    }
  };

  const onKey = (event: KeyboardEvent) => {
    const step = current.span / 8;
    const moves: Record<string, () => void> = {
      ArrowLeft: () => change({ ...current, x: current.x - step }),
      ArrowRight: () => change({ ...current, x: current.x + step }),
      ArrowUp: () => change({ ...current, y: current.y - step }),
      ArrowDown: () => change({ ...current, y: current.y + step }),
      "+": () => zoomAt(0.7),
      "=": () => zoomAt(0.7),
      "-": () => zoomAt(1.4),
      Enter: () => onPick?.([Math.round(current.x), Math.round(current.y)]),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    move();
  };

  const labels = useMemo(() => visibleLabels(pins, unit, selectedId), [pins, unit, selectedId]);

  return (
    <div className="map">
      <svg
        ref={ref}
        viewBox={`${current.x - current.span / 2} ${current.y - tall / 2} ${current.span} ${tall}`}
        role="application"
        aria-label={`${label}. Arrow keys move it, plus and minus zoom.${onPick ? " Enter places a pin in the middle." : ""}`}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: arrow keys move the map
        tabIndex={0}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
      >
        <Ground />
        {children}
        {pins.map((pin) => (
          <g
            key={pin.id}
            data-pin={pin.id}
            transform={`translate(${pin.at[0]} ${pin.at[1]}) scale(${unit})`}
            className={`pin pin-${pin.kind} ${pin.id === selectedId ? "pin-on" : ""}`}
          >
            <circle r={18} className="pin-touch" />
            <circle r={pin.id === selectedId ? 13 : 9} className="pin-dot" />
            <path d={SIGNS[pin.kind]} className="pin-sign" />
            {labels.has(pin.id) && (
              <text x={PIN_LABEL_OFFSET} y={5}>
                {pin.label}
              </text>
            )}
          </g>
        ))}
        {you && (
          <g transform={`translate(${you[0]} ${you[1]}) scale(${unit})`} className="map-you">
            <circle r={15} />
            <circle r={7} />
          </g>
        )}
      </svg>
      {onPick && <div className="map-cross" aria-hidden="true" />}
      <div className="map-zoom">
        <button type="button" onClick={() => zoomAt(0.6)} aria-label="Zoom in">
          +
        </button>
        <button type="button" onClick={() => zoomAt(1.6)} aria-label="Zoom out">
          −
        </button>
      </div>
      <a className="map-credit" href="https://www.openstreetmap.org/copyright" rel="noreferrer">
        © OpenStreetMap
      </a>
    </div>
  );
}
