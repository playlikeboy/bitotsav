import encodeQR from "qr";
import { useMemo } from "react";

/** Blank squares around the code. Scanners need four to find its edge. */
const QUIET = 4;

/** One path instead of a thousand squares, so a new code every 15 seconds costs little. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const { path, size } = useMemo(() => {
    const cells = encodeQR(text, "raw", { ecc: "low", border: QUIET });
    const parts = cells.flatMap((row, y) => row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : "")));
    return { path: parts.join(""), size: cells.length };
  }, [text]);
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges" data-qr={text}>
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
