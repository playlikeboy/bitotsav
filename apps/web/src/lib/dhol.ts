import type { DholResult, DholServerMessage, DholSide, DholState, DholTop } from "@bitotsav/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Connection, connect } from "./live.ts";

const SEND_EVERY_MS = 400;

export interface Dhol {
  state: DholState | undefined;
  side: DholSide | undefined;
  /** The fastest hands on each side, from the first taps until the next battle. */
  top: DholTop["top"] | undefined;
  /** How you did, once a battle ends. */
  result: DholResult | undefined;
  isOpen: boolean;
  /** Server time minus this device's time. */
  skew: number;
  tap: () => void;
}

/** Taps are counted here and sent a few times a second, which is gentler on a crowded network. */
export function useDhol(mode: "play" | "watch" | "off"): Dhol {
  const [state, setState] = useState<DholState>();
  const [side, setSide] = useState<DholSide>();
  const [top, setTop] = useState<DholTop["top"]>();
  const [result, setResult] = useState<DholResult>();
  const [isOpen, setIsOpen] = useState(false);
  const [skew, setSkew] = useState(0);
  const connection = useRef<Connection>(undefined);
  const waiting = useRef(0);

  useEffect(() => {
    if (mode === "off") return undefined;
    const live = connect(mode === "watch" ? "/play/dhol?watch=1" : "/play/dhol", {
      onMessage: (raw) => {
        const message = raw as DholServerMessage;
        if (message.type === "you") setSide(message.side);
        else if (message.type === "top") setTop(message.top);
        else if (message.type === "result") setResult(message);
        else if (message.type === "state") {
          setState(message);
          setSkew(message.now - Date.now());
          if (message.phase === "play" || message.phase === "result") return;
          setTop(undefined);
          setResult(undefined);
        }
      },
      onStatus: setIsOpen,
    });
    connection.current = live;
    const sender = setInterval(() => {
      if (!waiting.current) return;
      live.send(String(waiting.current));
      waiting.current = 0;
    }, SEND_EVERY_MS);
    return () => {
      clearInterval(sender);
      live.close();
    };
  }, [mode]);

  const tap = useCallback(() => {
    waiting.current += 1;
  }, []);
  return { state, side, top, result, isOpen, skew, tap };
}

/** Seconds left in this phase, ticking. */
export function useCountdown(state: DholState | undefined, skew: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, []);
  return state ? Math.max(0, Math.ceil((state.endsAt - now - skew) / 1000)) : 0;
}
