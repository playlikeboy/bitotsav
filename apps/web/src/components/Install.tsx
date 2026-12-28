import { useSyncExternalStore } from "react";

const APK_URL = "https://github.com/playlikeboy/bitotsav/releases/latest/download/bitotsav.apk";

interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>;
}

let offer: InstallPrompt | undefined;
const listeners = new Set<() => void>();
const tell = (next: InstallPrompt | undefined) => {
  offer = next;
  for (const listener of listeners) listener();
};
addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  tell(event as InstallPrompt);
});
addEventListener("appinstalled", () => tell(undefined));

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const isInstalled = () => matchMedia("(display-mode: standalone)").matches;
const isApple = () => /iPhone|iPad/.test(navigator.userAgent);

export function Install() {
  const prompt = useSyncExternalStore(subscribe, () => offer);
  if (isInstalled()) return <p>You are using the app. It opens with no signal.</p>;
  if (isApple()) return <p>In Safari, tap Share, then “Add to Home Screen”. The app then opens with no signal.</p>;
  return (
    <div className="stack">
      <p>Install it and it opens with no signal.</p>
      <div className="row">
        {prompt && (
          <button type="button" className="btn btn-small" onClick={() => void prompt.prompt()}>
            Install the app
          </button>
        )}
        <a href={APK_URL}>Download for Android</a>
      </div>
    </div>
  );
}
