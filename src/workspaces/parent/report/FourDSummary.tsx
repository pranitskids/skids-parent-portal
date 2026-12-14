// The child's 4D summary (WP 0 vocabulary): per group, conditions present / absent / not screened, and the overall risk.
// Inline styles: the same block on the staff report and (once signed off) in the parent app.
import type { ReactElement } from "react";
import {
  CONDITION_PARENT_INFO,
  FOUR_D_CATEGORY_LABELS,
  PARENT_CONTENT_REVIEW,
  type FourDReport,
} from "./fourd";

const RISK: Record<string, [string, string]> = { no_risk: ["No risk found", "#15803d"], possible_risk: ["Possible risk", "#b45309"], high_risk: ["High risk", "#b91c1c"] };
const MUTED = "#64748b", BORDER = "#e2e8f0";

export function FourDSummary({ report, pending, unmapped }: { report: FourDReport; pending?: boolean; unmapped?: string[] }): ReactElement {
  const [risk, colour] = RISK[report.overallRisk] ?? [report.overallRisk, MUTED];
  return (
    <section aria-label="4D summary" style={{ color: "#0f172a", fontSize: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <b style={{ color: colour, fontSize: 13 }}>{risk}</b>
        {pending && <span style={{ fontSize: 10, color: "#92400e", border: "1px solid #f59e0b", borderRadius: 999, padding: "1px 8px" }}>Pending SKIDS doctor sign-off · staff only</span>}
      </div>
      <table style={{ width: "100%", marginTop: 8, borderCollapse: "collapse" }}>
        <thead><tr style={{ color: MUTED, fontSize: 10, textAlign: "left" }}><th style={{ padding: "3px 0" }}>Group</th><th>Present</th><th>Absent</th><th>Not screened</th></tr></thead>
        <tbody>{(Object.keys(FOUR_D_CATEGORY_LABELS) as Array<keyof typeof FOUR_D_CATEGORY_LABELS>).map((cat) => {
          const s = report.summary[cat], found = report.categories[cat].filter((x) => x.status === "present");
          return <tr key={cat} style={{ borderTop: `1px solid ${BORDER}`, verticalAlign: "top" }}>
            <td style={{ padding: "4px 6px 4px 0" }}>{FOUR_D_CATEGORY_LABELS[cat]}{found.length > 0 && <div style={{ color: "#b45309", fontSize: 11 }}>{found.map((x) => x.condition.name + (x.condition.icdCode ? ` (${x.condition.icdCode})` : "")).join(", ")}</div>}</td>
            <td style={{ fontWeight: s.present ? 700 : 400, color: s.present ? "#b45309" : undefined }}>{s.present}</td><td>{s.absent}</td><td style={{ color: MUTED }}>{s.notScreened}</td></tr>;
        })}</tbody>
      </table>
      {/* 13.15: doctor-approved parent explanations, only once signed off; conditions without approved text show none. */}
      {!pending && PARENT_CONTENT_REVIEW.status === "signed_off" && (() => {
        const found = Object.values(report.categories).flat().flatMap((x) => {
          const info = CONDITION_PARENT_INFO[x.condition.id];
          return x.status === "present" && info ? [{ x, info }] : [];
        });
        return found.length > 0 && <div style={{ marginTop: 10 }}>{found.map(({ x, info: i }) => (
          <div key={x.condition.id} style={{ borderTop: `1px solid ${BORDER}`, padding: "6px 0" }}>
            <b>{x.condition.name}</b><p style={{ margin: "2px 0" }}>{i.description}</p>
            <p style={{ margin: "2px 0" }}><b>What to do:</b> {i.intervention}</p>
            {i.warningSign && <p style={{ margin: "2px 0", color: "#b91c1c" }}><b>See a doctor soon if:</b> {i.warningSign}</p>}
          </div>))}</div>;
      })()}
      {unmapped && unmapped.length > 0 && <p style={{ marginTop: 6, fontSize: 11, color: MUTED }}>Not in the 4D lists (for the doctor): {unmapped.join(", ")}</p>}
    </section>
  );
}
