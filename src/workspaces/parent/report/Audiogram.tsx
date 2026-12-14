// Audiogram (both ears, 250–8000 Hz) as a small SVG, in the usual audiology marks: right ear red O, left ear blue X.
// Inline styles so it prints, and reads the same on the staff report and in the parent app.
// Staff also get V3's pure-tone average and WHO grade; families get the thresholds only.
import type { ReactElement } from "react";

export type AudiogramData = {
  left: Record<string, number>;
  right: Record<string, number>;
  result?: { leftPTA: number; rightPTA: number; leftClassification: string; rightClassification: string; overallClassification: string; asymmetry: boolean; frequencyPattern: string };
};
const HZ = [250, 500, 1000, 2000, 4000, 8000];
const RIGHT = "#dc2626", LEFT = "#1d4ed8", MUTED = "#64748b", GRID = "#e2e8f0", PASS = 25;

export function Audiogram({ data, className, showScreeningPass = true }: { data: AudiogramData; className?: string; showScreeningPass?: boolean }): ReactElement {
  const W = 360, H = 240, P = { l: 40, r: 12, t: 22, b: 26 };
  const x = (i: number) => P.l + (i / (HZ.length - 1)) * (W - P.l - P.r);
  const y = (db: number) => P.t + ((Math.max(-10, Math.min(120, db)) + 10) / 130) * (H - P.t - P.b);
  const points = (ear: Record<string, number>) => HZ.map((hz, i) => [i, ear[hz]] as const).filter(([, v]) => typeof v === "number") as Array<readonly [number, number]>;
  const line = (pts: Array<readonly [number, number]>) => pts.map(([i, v], k) => `${k ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const r = points(data.right), l = points(data.left), res = data.result;
  return (
    <section className={className} aria-label="Audiogram" style={{ color: "#0f172a" }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", maxWidth: 420 }} role="img" aria-label="Hearing thresholds by pitch, both ears">
        {[0, 20, 40, 60, 80, 100, 120].map((db) => <g key={db}>
          <line x1={P.l} x2={W - P.r} y1={y(db)} y2={y(db)} stroke={GRID} />
          <text x={P.l - 6} y={y(db) + 3} textAnchor="end" fontSize={9} fill={MUTED}>{db}</text></g>)}
        {HZ.map((hz, i) => <g key={hz}>
          <line x1={x(i)} x2={x(i)} y1={P.t} y2={H - P.b} stroke={GRID} />
          <text x={x(i)} y={P.t - 8} textAnchor="middle" fontSize={9} fill={MUTED}>{hz >= 1000 ? `${hz / 1000}k` : hz}</text></g>)}
        {showScreeningPass && <><rect x={P.l} y={y(-10)} width={W - P.l - P.r} height={y(PASS) - y(-10)} fill="#16a34a" opacity={0.07} />
        <line x1={P.l} x2={W - P.r} y1={y(PASS)} y2={y(PASS)} stroke="#16a34a" strokeDasharray="4 3" />
        <text x={W - P.r - 2} y={y(PASS) - 3} textAnchor="end" fontSize={8} fill="#15803d">screening pass ≤ {PASS} dB</text></>}
        <path d={line(r)} fill="none" stroke={RIGHT} strokeWidth={1.5} />
        <path d={line(l)} fill="none" stroke={LEFT} strokeWidth={1.5} strokeDasharray="5 3" />
        {r.map(([i, v]) => <circle key={"r" + i} cx={x(i)} cy={y(v)} r={4.5} fill="#fff" stroke={RIGHT} strokeWidth={1.8} />)}
        {l.map(([i, v]) => <g key={"l" + i} stroke={LEFT} strokeWidth={1.8}><line x1={x(i) - 4} y1={y(v) - 4} x2={x(i) + 4} y2={y(v) + 4} /><line x1={x(i) - 4} y1={y(v) + 4} x2={x(i) + 4} y2={y(v) - 4} /></g>)}
        <text x={12} y={(P.t + H - P.b) / 2} fontSize={9} fill={MUTED} transform={`rotate(-90 12 ${(P.t + H - P.b) / 2})`} textAnchor="middle">dB HL (louder ↓)</text>
        <text x={(P.l + W - P.r) / 2} y={H - 8} fontSize={9} fill={MUTED} textAnchor="middle">Pitch (Hz)</text>
      </svg>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, fontSize: 11, color: MUTED }}>
        <span><b style={{ color: RIGHT }}>O</b> Right ear</span><span><b style={{ color: LEFT }}>X</b> Left ear</span>
        {res && <span>Average (500–4000 Hz): right {res.rightPTA} dB · {res.rightClassification}; left {res.leftPTA} dB · {res.leftClassification}{res.asymmetry ? " · ears differ by more than 15 dB" : ""}</span>}
      </div>
    </section>
  );
}
