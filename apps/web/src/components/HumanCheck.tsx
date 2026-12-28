import { useEffect, useRef, useState } from "react";

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface Turnstile {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile> | undefined;

function loadTurnstile(): Promise<Turnstile> {
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile did not start")));
    script.onerror = () => reject(new Error("Turnstile was blocked"));
    document.head.append(script);
  }).catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

interface HumanCheckProps {
  siteKey: string;
  onToken: (token: string | null) => void;
}

/** Cloudflare's check that a person, not a script, is asking for emails. Usually invisible work. */
export function HumanCheck({ siteKey, onToken }: HumanCheckProps) {
  const box = useRef<HTMLDivElement>(null);
  const [isBlocked, setIsBlocked] = useState(false);
  const report = useRef(onToken);
  useEffect(() => {
    report.current = onToken;
  });

  useEffect(() => {
    let id: string | undefined;
    let isGone = false;
    loadTurnstile()
      .then((turnstile) => {
        if (isGone || !box.current) return;
        id = turnstile.render(box.current, {
          sitekey: siteKey,
          theme: "light",
          size: "flexible",
          callback: (token: string) => report.current(token),
          "expired-callback": () => report.current(null),
          "error-callback": () => setIsBlocked(true),
        });
      })
      .catch(() => setIsBlocked(true));
    return () => {
      isGone = true;
      if (id) window.turnstile?.remove(id);
    };
  }, [siteKey]);

  return (
    <div>
      <div ref={box} className="human-check" />
      {isBlocked && (
        <p className="notice notice-bad" role="alert">
          The browser check could not load. Turn off your ad blocker for this page, or try another network, then reload.
        </p>
      )}
    </div>
  );
}
