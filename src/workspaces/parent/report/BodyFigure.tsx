// The SKIDS child pictogram (boy or girl line figure) with organ markers placed
// as in the SKIDS parents app: green when healthy, pink when something needs
// attention. Drawings from ./skidsFigure (extracted from the SKIDS parents app).
import { SKIDS_FIGURE } from "./skidsFigure";

type Glyph = keyof typeof SKIDS_FIGURE.glyphs;
// Marker centres from the SKIDS app (top/right offsets of a 14px marker on the figure), by report node id.
const AT = (w: number, top: number, right: number): [number, number] => [w - right - 7, top + 7];
const MARKERS = (w: number): Record<string, Array<{ at: [number, number]; glyph: Glyph | null; icon?: string; flip?: boolean }>> => ({
  eyes: [{ at: AT(w, 24, 43), glyph: "eye" }, { at: AT(w, 24, 60), glyph: "eye" }],
  ears: [{ at: AT(w, 32, 76), glyph: "ear" }, { at: AT(w, 32, 28), glyph: "ear", flip: true }],
  dental: [{ at: AT(w, 42, 52), glyph: "dental" }],
  throat: [{ at: AT(w, 60, 52), glyph: "throat" }],
  lungs: [{ at: AT(w, 92, 52), glyph: "lungs" }],
  heart: [{ at: AT(w, 102, 34), glyph: "heart" }],
  skin: [{ at: AT(w, 160, 98), glyph: "skin" }],
  blood: [{ at: AT(w, 160, 6), glyph: null, icon: "drop" }],  // SkidLeap's haemoglobin check, on the other hand
  growth: [],
});
export const NODE_POS = MARKERS(118);
export type FigureNode = { id: string; status: string; icon: string };
export function BodyFigure({ nodes, onPick, width = 150, sex }: { nodes: FigureNode[]; onPick?: (id: string) => void; width?: number; sex?: string | null }) {
  const fig = sex === "F" ? SKIDS_FIGURE.girl : SKIDS_FIGURE.boy;
  const [, , w = 118, h = 377] = fig.viewBox.split(" ").map(Number);
  const marks = MARKERS(w);
  // One marker set per node; when a node repeats, the most serious status wins.
  const priority: Record<string, number> = { healthy: 0, not_checked: 1, attention: 2 };
  const uniqueNodes = new Map<string, FigureNode>();
  for (const node of nodes) {
    const previous = uniqueNodes.get(node.id);
    if (!previous || (priority[node.status] ?? 2) > (priority[previous.status] ?? 2)) uniqueNodes.set(node.id, node);
  }
  return (
    <svg viewBox={`-8 -10 ${w + 16} ${h + 18}`} width={width} role="img" aria-label="The child's figure with the screening results" style={{ overflow: "visible", display: "block" }}>
      {fig.paths.map((p, i) => <path key={i} d={p.d} fill={p.fill ?? "none"} stroke={p.stroke ?? "none"} strokeWidth={p.sw ?? (p.stroke ? 2 : undefined)} fillRule={(p.rule as "evenodd" | undefined) ?? undefined} />)}
      {[...uniqueNodes.values()].flatMap((n) => (marks[n.id] ?? []).map((m, i) => {
        const ok = n.status === "healthy";
        const [x, y] = m.at;
        return (
          <g key={n.id + i} transform={`translate(${x - 7} ${y - 7})`} style={{ cursor: onPick ? "pointer" : "default" }} onClick={() => onPick?.(n.id)}>
            <title>{`${n.id}: ${ok ? "healthy" : "needs attention"}`}</title>
            <circle cx="7" cy="7" r="7" fill={ok ? "#CAEFCF" : "#F0C5C5"} />
            {m.glyph ? SKIDS_FIGURE.glyphs[m.glyph].filter((_, j) => m.glyph !== "skin" || j === 1).map((g, j) => <path key={j} d={g.d} fill={g.fill ?? "#111"} fillRule={(g.rule as "evenodd" | undefined) ?? undefined} transform={m.flip ? "translate(13 0) scale(-1 1)" : undefined} />)
              : <g transform="translate(2.4 2.4)"><Icon name={m.icon ?? "check"} size={9.2} color="#111" width={2.2} /></g>}
          </g>
        );
      }))}
    </svg>
  );
}
const ICONS: Record<string, string> = {
  eye: "M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z",
  ear: "M7 9a5 5 0 1 1 10 0c0 3-3 4-3 7a3 3 0 0 1-6 0M10 10a2 2 0 0 1 4 0",
  tooth: "M7 3c-2 0-3 2-3 4 0 4 2 5 2 9 0 3 1 5 2.5 5S10 17 12 17s2 4 3.5 4S18 19 18 16c0-4 2-5 2-9 0-2-1-4-3-4-2 0-3 1-5 1S9 3 7 3z",
  throat: "M8 3v6a4 4 0 0 0 8 0V3M12 13v8",
  heart: "M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z",
  lungs: "M12 4v8M12 9c-2 0-3 1-4 3s-3 5-3 7c0 1 1 2 2 2 3 0 5-2 5-5M12 9c2 0 3 1 4 3s3 5 3 7c0 1-1 2-2 2-3 0-5-2-5-5",
  skin: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM8 12c2-2 6-2 8 0M8 15c2-2 6-2 8 0",
  drop: "M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11zM9 15a3 3 0 0 0 3 3",
  ruler: "M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4",
  check: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12.5l2.5 2.5L16 9.5",
  alert: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v6M12 16.5v.5",
  belly: "M8 4c-2 3-3 6-2 9s4 6 7 6 5-2 5-4-2-3-4-3-3-1-3-3 1-4 0-5",
  doc: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5",
  home: "M3 11l9-8 9 8M5 10v11h5v-6h4v6h5V10",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0",
  book: "M4 4h7a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-5a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h5zM6.5 8h3M6.5 11h3",
  bowl: "M3 11h18a9 9 0 0 1-18 0zM8 21h8M9 7c0-2 2-2 2-4M13 7c0-2 2-2 2-4",
};

export function Icon({ name, size = 18, color = "currentColor", width = 2 }: { name: string; size?: number; color?: string; width?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name] ?? ICONS.check} />
    </svg>
  );
}
