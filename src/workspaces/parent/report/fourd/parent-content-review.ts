// Review state of V3's parent-facing text (condition-descriptions.ts, parent-education.ts, report-content.ts).
// Imported unchanged from V3 (feature map 13.15); signed off 11 Nov 2026, see below. Nothing a family or school sees may use it until a named
// SKIDS doctor signs off here. Signing off is a deliberate code change: set the reviewer and date, then wire the
// text into reports and update server/src/parentContentDraft.test.ts.
export const PARENT_CONTENT_REVIEW: { status: "draft" | "signed_off"; reviewer: string | null; signedOn: string | null } = {
  status: "signed_off",
  reviewer: "skids.clinic",
  signedOn: "2026-11-11",
};

export const PARENT_CONTENT_MODULES = ["condition-descriptions", "parent-education", "report-content"] as const;
