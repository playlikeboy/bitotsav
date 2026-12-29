import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { type Box, cameraFor, onCampus, type Point, type Size, turned, useCamera } from "./campus/camera.ts";
import { useGestures, zoomed } from "./campus/gestures.ts";
import { type Pin, visibleLabels } from "./campus/labels.ts";
import { Ground, PinMark, type You, YouMark } from "./campus/marks.tsx";
import "../styles/map.css";

export type { Pin, You };
/** Something to show: one spot from close by, or all of a box. */
export type Look = { at: Point } | { box: Box };
/** Someone to keep in view, with the way they are going at the top of the screen. */
export interface Follow {
  at: Point;
  bearing: number;
}

interface CampusMapProps {
  label: string;
  pins: readonly Pin[];
  selectedId?: string | null | undefined;
  you?: You | null;
  /** Moves the map whenever a new object arrives, even for the same spot. */
  look?: Look | null | undefined;
  follow?: Follow | null;
  /** Someone moved the map by hand, so it should stop following. */
  onMove?: () => void;
  onSelect?: (id: string) => void;
  /** Tap anywhere to choose a spot. Enter chooses the middle of the map. */
  onPick?: (at: [number, number]) => void;
  /** Buttons that sit above the zoom buttons. */
  tools?: ReactNode;
  /** Drawn on the ground, below the pins. */
  children?: ReactNode;
}

const CLOSE_SPAN = 480;
const FOLLOW_METRES_PER_PIXEL = 0.45;
/** People see more of what is ahead when they stand low on the screen. */
const FOLLOW_DROP = 0.2;

function useSize() {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<Size>({ width: 360, height: 480 });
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

export function CampusMap({ label, pins, selectedId, you, look, follow, onMove, onSelect, onPick, tools, children }: CampusMapProps) {
  const { ref, size } = useSize();
  const { camera, read, jump, glide } = useCamera(size);
  const { x, y, span, bearing } = camera;
  const unit = span / size.width;
  const tall = unit * size.height;

  // A box is fitted again when the map changes size, unless someone has moved the map since.
  const isMovedByHand = useRef(false);
  const lastLook = useRef<Look>(null);
  useEffect(() => {
    if (!look || (look === lastLook.current && isMovedByHand.current)) return;
    const isFirst = lastLook.current === null;
    lastLook.current = look;
    isMovedByHand.current = false;
    const to = "box" in look ? cameraFor(look.box, size) : { x: look.at[0], y: look.at[1], span: Math.min(read().span, CLOSE_SPAN) };
    if (isFirst) jump(to);
    else glide(to);
  }, [look, size, read, jump, glide]);

  /** Metres to a pixel while following someone. It is kept apart because the camera may be half way through a move. */
  const followScale = useRef(FOLLOW_METRES_PER_PIXEL);
  const [followX, followY, followBearing] = follow ? [...follow.at, follow.bearing] : [];
  useEffect(() => {
    if (followX === undefined || followY === undefined || followBearing === undefined) {
      followScale.current = FOLLOW_METRES_PER_PIXEL;
      return;
    }
    const scale = followScale.current;
    const [east, south] = turned([0, -scale * size.height * FOLLOW_DROP], followBearing);
    glide({ x: followX + east, y: followY + south, span: scale * size.width, bearing: followBearing });
  }, [followX, followY, followBearing, size, glide]);

  const gestures = useGestures({
    svg: ref,
    size,
    read,
    move: (to) => {
      isMovedByHand.current = true;
      jump(to);
      onMove?.();
    },
    onTap: (target, at) => {
      const pinId = target?.closest("[data-pin]")?.getAttribute("data-pin");
      if (pinId && onSelect) onSelect(pinId);
      else onPick?.(onCampus(at));
    },
    onEnter: onPick && (() => onPick(onCampus([read().x, read().y]))),
  });
  const zoom = (factor: number) => {
    const to = zoomed(read(), factor, [read().x, read().y]);
    // Someone who zooms while they walk keeps that zoom.
    if (follow) followScale.current = to.span / size.width;
    glide(to);
  };

  const labels = useMemo(() => visibleLabels(pins, unit, bearing, selectedId), [pins, unit, bearing, selectedId]);

  return (
    <div className="map">
      <svg
        ref={ref}
        viewBox={`${x - span / 2} ${y - tall / 2} ${span} ${tall}`}
        role="application"
        aria-label={`${label}. Arrow keys move it, plus and minus zoom.${onPick ? " Enter places a pin in the middle." : ""}`}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: arrow keys move the map
        tabIndex={0}
        style={{ "--unit": unit } as CSSProperties}
        {...gestures}
      >
        <g transform={bearing ? `rotate(${-bearing} ${x} ${y})` : undefined}>
          <Ground />
          {children}
          {pins.map((pin) => (
            <PinMark key={pin.id} pin={pin} isOn={pin.id === selectedId} hasLabel={labels.has(pin.id)} unit={unit} bearing={bearing} />
          ))}
          {you && <YouMark you={you} unit={unit} />}
        </g>
      </svg>
      {onPick && <div className="map-cross" aria-hidden="true" />}
      <div className="map-tools">
        {tools}
        <div className="map-zoom">
          <button type="button" onClick={() => zoom(0.6)} aria-label="Zoom in">
            +
          </button>
          <button type="button" onClick={() => zoom(1.6)} aria-label="Zoom out">
            −
          </button>
        </div>
      </div>
      <a className="map-credit" href="https://www.openstreetmap.org/copyright" rel="noreferrer">
        © OpenStreetMap
      </a>
    </div>
  );
}
