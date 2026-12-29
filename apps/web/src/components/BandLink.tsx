import { type FormEvent, useEffect, useRef, useState } from "react";
import { api } from "../lib/api.ts";
import { startScanner } from "../lib/scanner.ts";
import { useAction } from "../lib/store.ts";
import { Failure, Field, Notice } from "./parts.tsx";

/** Help desk: joins a printed wristband to someone's pass after checking their college ID. */
export function BandLink({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stop = useRef<() => void>(undefined);
  const [passId, setPassId] = useState("");
  const [band, setBand] = useState("");
  const [isDone, setIsDone] = useState(false);
  const link = useAction(async () => {
    await api("/crew/band", { method: "POST", body: { passId, band: band.trim() } });
    setIsDone(true);
    setPassId("");
    setBand("");
  });

  useEffect(() => {
    dialog.current?.showModal();
    return () => stop.current?.();
  }, []);

  const scan = async () => {
    if (!video.current) return;
    stop.current?.();
    stop.current = await startScanner(video.current, (text) => {
      if (!text.startsWith("BW1:")) return;
      setBand(text);
      stop.current?.();
    }).catch(() => undefined);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setIsDone(false);
    void link.run();
  };

  return (
    <dialog ref={dialog} className="dialog" onClose={onClose} aria-labelledby="band-title">
      <form className="stack" onSubmit={submit}>
        <h2 id="band-title">Link a wristband</h2>
        <p>Check their college ID first. Whoever wears the band can walk in with it.</p>
        <Field label="Their pass code" value={passId} onChange={(event) => setPassId(event.target.value)} autoCapitalize="characters" autoComplete="off" required />
        <Field label="Wristband code" value={band} onChange={(event) => setBand(event.target.value)} autoComplete="off" required />
        <video ref={video} muted playsInline className="dialog-video" />
        <button type="button" className="btn btn-quiet" onClick={() => void scan()}>
          Scan the wristband
        </button>
        <Failure error={link.error} />
        {isDone && <Notice tone="good">Linked. The band now works at the gate.</Notice>}
        <div className="row">
          <button type="submit" className="btn" disabled={link.isBusy} aria-busy={link.isBusy}>
            Link it
          </button>
          <button type="button" className="link" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
      </form>
    </dialog>
  );
}
