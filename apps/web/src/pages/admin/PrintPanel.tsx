import { useState } from "react";
import { Failure, Field } from "../../components/parts.tsx";
import { QrCode } from "../../components/QrCode.tsx";
import { api } from "../../lib/api.ts";
import { useAction } from "../../lib/store.ts";

interface Stamp {
  id: string;
  name: string;
  url: string;
}

export function PrintPanel() {
  const [count, setCount] = useState("24");
  const [bands, setBands] = useState<string[]>([]);
  const [stamps, setStamps] = useState<Stamp[]>([]);
  const makeBands = useAction(async () => {
    setStamps([]);
    setBands(await api<string[]>(`/admin/print/bands?count=${Number(count) || 24}`, { method: "POST" }));
  });
  const showStamps = useAction(async () => {
    setBands([]);
    setStamps(await api<Stamp[]>("/admin/print/stamps"));
  });
  return (
    <div className="stack-l">
      <div className="stack no-print">
        <h2>Wristbands</h2>
        <p>Each code is signed, so nobody can print their own. A band does nothing until the help desk links it to a pass. Every batch is new.</p>
        <div className="row">
          <Field label="How many" type="number" min={1} max={200} value={count} onChange={(event) => setCount(event.target.value)} />
          <button type="button" className="btn" disabled={makeBands.isBusy} aria-busy={makeBands.isBusy} onClick={() => void makeBands.run()}>
            Make wristband codes
          </button>
        </div>
        <h2>Stamp trail</h2>
        <p>One poster for each place. Put them up on the morning of day 1 and photograph them, so you can tell if one goes missing.</p>
        <div className="row">
          <button type="button" className="btn btn-quiet" disabled={showStamps.isBusy} aria-busy={showStamps.isBusy} onClick={() => void showStamps.run()}>
            Show the posters
          </button>
          {(bands.length > 0 || stamps.length > 0) && (
            <button type="button" className="btn" onClick={() => print()}>
              Print
            </button>
          )}
        </div>
        <Failure error={makeBands.error ?? showStamps.error} />
      </div>
      {bands.length > 0 && (
        <div className="sheet">
          {bands.map((band, index) => (
            <figure key={band}>
              <QrCode text={band} label="Wristband code" />
              <figcaption>Bitotsav band {index + 1}</figcaption>
            </figure>
          ))}
        </div>
      )}
      {stamps.length > 0 && (
        <div className="sheet sheet-large">
          {stamps.map((stamp) => (
            <figure key={stamp.id}>
              <QrCode text={stamp.url} label={`Stamp code for ${stamp.name}`} />
              <figcaption>
                {stamp.name}
                <br />
                Scan to collect this Bitotsav stamp
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
