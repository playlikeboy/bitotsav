import { type KeyboardEvent, type PointerEvent, type RefObject, useEffect, useRef } from "react";
import { type Camera, clamp, MAX_SPAN, MIN_SPAN, type Point, type Size, turned } from "./camera.ts";

const TAP_SLOP = 8;
const WHEEL_RATE = 0.0016;
const KEY_STEP = 1 / 8;

interface GestureOptions {
  svg: RefObject<SVGSVGElement | null>;
  size: Size;
  read: () => Camera;
  /** Called with every move people make by hand. */
  move: (to: Partial<Camera>) => void;
  onTap: (target: Element | null, at: Point) => void;
  onEnter: (() => void) | undefined;
}

interface Gestures {
  onPointerDown: (event: PointerEvent<SVGSVGElement>) => void;
  onPointerMove: (event: PointerEvent<SVGSVGElement>) => void;
  onPointerUp: (event: PointerEvent<SVGSVGElement>) => void;
  onPointerCancel: (event: PointerEvent<SVGSVGElement>) => void;
  onKeyDown: (event: KeyboardEvent) => void;
}

/** Zooms while keeping one spot on the ground still. */
export function zoomed({ x, y, span }: Camera, factor: number, about: Point): Pick<Camera, "x" | "y" | "span"> {
  const next = clamp(span * factor, MIN_SPAN, MAX_SPAN);
  const ratio = next / span;
  return { x: about[0] + (x - about[0]) * ratio, y: about[1] + (y - about[1]) * ratio, span: next };
}

/** Drag, pinch, wheel, arrow keys and taps. */
export function useGestures({ svg, size, read, move, onTap, onEnter }: GestureOptions): Gestures {
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef({ moved: 0, target: null as Element | null });

  /** A distance on the screen as a distance on the ground. */
  const toGround = ([x, y]: Point): [number, number] => {
    const { span, bearing } = read();
    const unit = span / size.width;
    return turned([x * unit, y * unit], bearing);
  };
  const toMap = (clientX: number, clientY: number): [number, number] => {
    const { x, y } = read();
    const box = svg.current?.getBoundingClientRect();
    if (!box) return [x, y];
    const [east, south] = toGround([clientX - box.left - box.width / 2, clientY - box.top - box.height / 2]);
    return [x + east, y + south];
  };
  const pan = (step: Point) => {
    const { x, y } = read();
    const [east, south] = toGround(step);
    move({ x: x + east, y: y + south });
  };

  const onWheel = useRef<(event: WheelEvent) => void>(undefined);
  useEffect(() => {
    onWheel.current = (event) => {
      event.preventDefault();
      move(zoomed(read(), Math.exp(event.deltaY * WHEEL_RATE), toMap(event.clientX, event.clientY)));
    };
  });
  useEffect(() => {
    const element = svg.current;
    // React attaches wheel listeners as passive, which cannot stop the page scrolling.
    const listen = (event: WheelEvent) => onWheel.current?.(event);
    element?.addEventListener("wheel", listen, { passive: false });
    return () => element?.removeEventListener("wheel", listen);
  }, [svg]);

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    if (!pointers.current.size) gesture.current = { moved: 0, target: event.target as Element };
    pointers.current.set(event.pointerId, [event.clientX, event.clientY]);
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const before = pointers.current.get(event.pointerId);
    if (!before) return;
    const after: Point = [event.clientX, event.clientY];
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, after);
    gesture.current.moved += Math.hypot(after[0] - before[0], after[1] - before[1]);
    if (gesture.current.moved < TAP_SLOP) return;
    if (!other) return pan([before[0] - after[0], before[1] - after[1]]);
    const spread = (point: Point) => Math.max(1, Math.hypot(point[0] - other[0], point[1] - other[1]));
    move(zoomed(read(), spread(before) / spread(after), toMap((after[0] + other[0]) / 2, (after[1] + other[1]) / 2)));
  };

  const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    const isTap = pointers.current.size === 1 && gesture.current.moved < TAP_SLOP;
    pointers.current.delete(event.pointerId);
    if (isTap && event.type !== "pointercancel") onTap(gesture.current.target, toMap(event.clientX, event.clientY));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = size.width * KEY_STEP;
    const zoom = (factor: number) => () => {
      const { x, y } = read();
      move(zoomed(read(), factor, [x, y]));
    };
    const moves: Record<string, (() => void) | undefined> = {
      ArrowLeft: () => pan([-step, 0]),
      ArrowRight: () => pan([step, 0]),
      ArrowUp: () => pan([0, -step]),
      ArrowDown: () => pan([0, step]),
      "+": zoom(0.7),
      "=": zoom(0.7),
      "-": zoom(1.4),
      Enter: onEnter,
    };
    const act = moves[event.key];
    if (!act) return;
    event.preventDefault();
    act();
  };

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onKeyDown };
}
