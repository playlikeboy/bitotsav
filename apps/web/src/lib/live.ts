import type { LiveAlert } from "@bitotsav/shared";
import { refreshSoon } from "./store.ts";

const PING_MS = 40_000;
const MAX_WAIT_MS = 60_000;

const socketUrl = (path: string) => `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api${path}`;

export interface Connection {
  send: (text: string) => void;
  close: () => void;
}

interface Handlers {
  onMessage: (message: unknown) => void;
  onStatus?: (isOpen: boolean) => void;
}

/** A socket that comes back by itself, waiting longer each time and stopping while the app is hidden. */
export function connect(path: string, { onMessage, onStatus }: Handlers): Connection {
  let socket: WebSocket | undefined;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isDone = false;
  let isWaitingForPong = false;

  const open = () => {
    clearTimeout(timer);
    if (isDone || document.hidden || (socket && socket.readyState <= WebSocket.OPEN)) return;
    socket = new WebSocket(socketUrl(path));
    isWaitingForPong = false;
    socket.onopen = () => {
      failures = 0;
      onStatus?.(true);
    };
    socket.onmessage = ({ data }) => {
      isWaitingForPong = false;
      if (data !== "pong") onMessage(JSON.parse(String(data)));
    };
    socket.onclose = ({ code }) => {
      onStatus?.(false);
      // 4001: the same account opened this somewhere else, so stay closed.
      if (code === 4001) isDone = true;
      if (!isDone) timer = setTimeout(open, Math.min(MAX_WAIT_MS, 1000 * 2 ** failures++) * (0.5 + Math.random()));
    };
  };

  /** A phone that changes networks keeps a socket that looks open and never speaks again. */
  const replace = () => {
    if (socket) {
      socket.onclose = null;
      socket.onmessage = null;
      socket.close();
      socket = undefined;
      onStatus?.(false);
    }
    open();
  };
  const ping = setInterval(() => {
    if (socket?.readyState !== WebSocket.OPEN) return;
    if (isWaitingForPong) {
      replace();
      return;
    }
    isWaitingForPong = true;
    socket.send("ping");
  }, PING_MS);
  document.addEventListener("visibilitychange", open);
  addEventListener("online", replace);
  open();

  return {
    send: (text) => {
      if (socket?.readyState === WebSocket.OPEN) socket.send(text);
    },
    close: () => {
      isDone = true;
      clearTimeout(timer);
      clearInterval(ping);
      document.removeEventListener("visibilitychange", open);
      removeEventListener("online", replace);
      socket?.close(1000);
    },
  };
}

type NewsMessage = { type: "alert"; alert: LiveAlert } | { type: "announcement" | "events" | "leaderboard" };

const PATHS: Record<NewsMessage["type"], readonly string[]> = {
  alert: ["/now", "/alerts"],
  announcement: ["/now", "/alerts"],
  events: ["/events"],
  leaderboard: ["/leaderboard"],
};
const ALL_PATHS = [...new Set(Object.values(PATHS).flat())];

/** After a gap, such as a locked phone, everything is fetched again in case news was missed. */
export function listenForNews(onAlert?: (alert: LiveAlert) => void): Connection {
  let wasOpen = false;
  return connect("/live", {
    onMessage: (message) => {
      const news = message as NewsMessage;
      for (const path of PATHS[news.type] ?? []) refreshSoon(path);
      if (news.type === "alert") onAlert?.(news.alert);
    },
    onStatus: (isOpen) => {
      if (!isOpen) return;
      if (wasOpen) for (const path of ALL_PATHS) refreshSoon(path);
      wasOpen = true;
    },
  });
}
