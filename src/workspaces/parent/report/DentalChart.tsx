// Dental chart (FDI notation): permanent teeth 11-48, milk teeth 51-85, in the
// usual four quadrants as seen facing the child (their right on the left).
// Read-only in the parent app; in the doctor's review, tapping a tooth cycles
// none → Decayed → Missing → Filled.
export type ToothMark = "D" | "M" | "F";
const COLOUR: Record<ToothMark | "N", string> = { N: "#bfe6f7", D: "#8b5a2b", M: "#e05252", F: "#29a3dc" };
const LABEL: Record<ToothMark, string> = { D: "Decayed", M: "Missing", F: "Filled" };
const MILK = "ABCDE";

// Rows across the mouth, left to right on screen.
const ROWS: Array<{ q: [number, number]; n: number; milk: boolean }> = [
  { q: [1, 2], n: 8, milk: false }, { q: [5, 6], n: 5, milk: true },
  { q: [8, 7], n: 5, milk: true }, { q: [4, 3], n: 8, milk: false },
];

export function DentalChart({ teeth, onChange, quadrants }: {
  teeth: Record<string, ToothMark>; onChange?: (t: Record<string, ToothMark>) => void; quadrants?: string[];
}) {
  const tap = (id: string) => {
    if (!onChange) return;
    const order: Array<ToothMark | undefined> = [undefined, "D", "M", "F"];
    const next = order[(order.indexOf(teeth[id]) + 1) % order.length];
    const t = { ...teeth };
    if (next) t[id] = next; else delete t[id];
    onChange(t);
  };
  const W = 30, G = 4, mid = 12;
  const width = 2 * 8 * (W + G) + mid;
  const rowY = [0, 46, 112, 158];
  const tooth = (id: string, x: number, y: number, label: string, small: boolean) => {
    const mark = teeth[id];
    const h = small ? 30 : 38;
    return (
      <g key={id} transform={`translate(${x} ${y + (small ? 4 : 0)})`} onClick={() => tap(id)} style={{ cursor: onChange ? "pointer" : "default" }}>
        <title>{`Tooth ${id}${mark ? `: ${LABEL[mark]}` : ""}`}</title>
        <rect width={W} height={h} rx={small ? 9 : 11} fill={COLOUR[mark ?? "N"]} stroke={mark ? "#00000033" : "#8fcbe6"} />
        {mark === "M" && <path d={`M6 6 L${W - 6} ${h - 6} M${W - 6} 6 L6 ${h - 6}`} stroke="#fff" strokeWidth="2" />}
        <text x={W / 2} y={h / 2 + 4} textAnchor="middle" fontSize="11" fontWeight="600" fill={mark ? "#fff" : "#2b5f7a"}>{label}</text>
      </g>
    );
  };
  const cells = ROWS.flatMap((r, ri) => {
    const out = [];
    const span = r.n * (W + G);
    const offset = (8 - r.n) * (W + G);
    for (let i = 0; i < r.n; i++) {
      const left = r.n - i;           // left half runs from the back tooth to the front
      out.push(tooth(`${r.q[0]}${left}`, offset + i * (W + G), rowY[ri] ?? 0, r.milk ? (MILK[left - 1] ?? "") : String(left), r.milk));
      out.push(tooth(`${r.q[1]}${i + 1}`, 8 * (W + G) + mid + i * (W + G), rowY[ri] ?? 0, r.milk ? (MILK[i] ?? "") : String(i + 1), r.milk));
    }
    void span;
    return out;
  });
  const badge = (i: number, x: number, y: number) => quadrants && (
    <g transform={`translate(${x} ${y})`}><rect width="68" height="20" rx="10" fill={quadrants[i] === "normal" ? "#4e9a2a" : "#d64545"} />
      <text x="34" y="14" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#fff">{quadrants[i] === "normal" ? "Normal" : "Attention"}</text></g>
  );
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <svg viewBox={`-4 ${quadrants ? -28 : -4} ${width + 8} ${quadrants ? 252 : 206}`} width="100%" role="img" aria-label="Dental chart">
        <line x1={8 * (W + G) + mid / 2 - 2} y1={-4} x2={8 * (W + G) + mid / 2 - 2} y2={200} stroke="#c9ccd3" />
        <line x1={0} y1={98} x2={width} y2={98} stroke="#c9ccd3" />
        <text x={4} y={96} fontSize="10" fill="#7a8090">Right</text><text x={width - 4} y={96} fontSize="10" fill="#7a8090" textAnchor="end">Left</text>
        {cells}
        {badge(0, 0, -26)}{badge(1, width - 68, -26)}{badge(3, 0, 204)}{badge(2, width - 68, 204)}
      </svg>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 12, color: "#4b5060" }}>
        {(["D", "M", "F"] as ToothMark[]).map((k) => <span key={k} style={{ display: "flex", alignItems: "center", gap: 5 }}><i style={{ width: 11, height: 11, borderRadius: 99, background: COLOUR[k], display: "inline-block" }} />{LABEL[k]}</span>)}
        <span>1–8 permanent · A–E milk teeth</span>
      </div>
    </div>
  );
}
