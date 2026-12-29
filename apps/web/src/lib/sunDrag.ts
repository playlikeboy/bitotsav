import { type PointerEvent, useRef } from "react";
import { minuteUnder } from "./sun.ts";

/** A finger that has gone this far sideways is dragging, in pixels. */
const DRAG_PX = 6;

type Handler = (event: PointerEvent<HTMLElement>) => void;
interface SunDrag {
  onPointerDown: Handler;
  onPointerMove: Handler;
  onPointerUp: Handler;
  onPointerCancel: Handler;
}

/**
 * A tap or a sideways drag anywhere in the sky moves the sun. A finger that goes up or down scrolls
 * the page and leaves the sun alone: the browser takes the pointer away before anything has changed.
 */
export function useSunDrag(onChange: (minute: number) => void): SunDrag {
  const press = useRef<{ from: number; isDragging: boolean } | null>(null);
  const follow = ({ currentTarget, clientX }: PointerEvent<HTMLElement>) => {
    const { left, width } = currentTarget.getBoundingClientRect();
    onChange(minuteUnder(clientX - left, width));
  };
  const letGo = () => {
    press.current = null;
  };
  return {
    onPointerDown: (event) => {
      if (event.button !== 0 || !event.isPrimary) return;
      const isMouse = event.pointerType === "mouse";
      event.currentTarget.setPointerCapture(event.pointerId);
      press.current = { from: event.clientX, isDragging: isMouse };
      if (isMouse) follow(event);
    },
    onPointerMove: (event) => {
      if (!press.current || !event.isPrimary) return;
      const { from, isDragging } = press.current;
      if (!isDragging && Math.abs(event.clientX - from) < DRAG_PX) return;
      press.current = { from, isDragging: true };
      follow(event);
    },
    onPointerUp: (event) => {
      if (!press.current || !event.isPrimary) return;
      follow(event);
      letGo();
    },
    onPointerCancel: letGo,
  };
}
