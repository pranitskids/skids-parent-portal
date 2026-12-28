/* Ported from Leap (skidsleap src/parent/ParentApp.tsx Report view + helpers), Owner 30 Nov 2026.
   Renders the doctor-signed family report: summary/clean view with the SKIDS body figure, organ cards,
   and the detailed exam view with dental chart, audiogram and 4D summary. Data comes from the platform
   FamilyReportProjection via ./fromPlatform — only doctor-signed, released data is shown. */
import React, { useCallback, useState } from "react";

/** "SKIDS J&K 080 6548 1542" -> "tel:+918065481542" (same rule as @skids/shared/helpline). */
/** Same text as SCREENING_FINDINGS_NOTE in @skids/shared/glossary. */
export const SCREENING_FINDINGS_NOTE = "Why a screening points out so much: a screening is designed to flag everything that might need a closer look, so that nothing is missed. Some findings, such as ear wax, large tonsils, tooth stains or early tooth decay, can change by the time your child sees a doctor: wax often clears, and tonsils settle after a cold. The doctor may confirm, change or clear a finding, and that is expected. This is how child screening works the world over: check widely first, then let a doctor decide. It is better to look and find nothing than to miss something.";
export const helplineTel = (helpline: string): string => `tel:+91${helpline.replace(/\D/g, "").replace(/^0/, "")}`;
import type { FourDReport } from "./fourd";
import { BodyFigure, Icon } from "./BodyFigure";
import { DentalChart, type ToothMark } from "./DentalChart";
import { Audiogram, type AudiogramData } from "./Audiogram";
import { FourDSummary } from "./FourDSummary";
import "./parent.css";
import { AtlasReader } from "./AtlasReader";
import type { AtlasItemDetailResponse } from "../../../api/types";

type LegacyReport = never;
const bhvIcon = (_type: string): string | null => null;
export type JoinPlan = { type: string; name: string };
export type JoinInfo = { ready: boolean; plans: JoinPlan[]; phoneTail: string | null; lifeRecordUrl: string | null;
  orders?: Array<{ id: string; plan: string; amount: string; status: string; paid_at: string | null; refunded_at: string | null; invoice_no: string | null; credit_no: string | null }> };

// The SKIDS parent app. Every value shown comes from /api/parent/:token (or
// /api/visa/:code for the partner desk). Sections without data are not shown.

type Node = { id: string; label: string; icon: string; side: "L" | "R"; status: "healthy" | "attention" };
type OrganCard = {
  awaitingReview?: boolean; organSystem: string; title: string; about: string; method: string; status: string;
  items: Array<{ region: string; finding: string; severity: string }>; detail: { title: string; body: string | null } | null;
  checked?: Array<{ name: string; status: "clear" | "found"; title?: string; info?: string }>; packageName?: string | null;
  howCommon?: string | null; meaning?: string | null; todo?: string | null; story?: Pick | null;
  guide?: { chapterId: string; chapterTitle: string; atAge: { label: string; title: string; body: string } | null; wonder: { n: string; u: string; f: string } | null;
    nurture: Array<{ title: string; body: string }>; watch: string[]; ask: string[]; flags: Array<{ title: string; body: string }>; keep: string[] } | null;
  doctor?: string | null; dental?: { teeth: Record<string, ToothMark>; dmft: number; dmftMilk: number; quadrants: string[]; gingivitis: string } | null };
type Ingredient = { name: string; group: "carb" | "protein" | "fat" | "fibre" | "micro"; note?: string };
type MealItem = { name: string; portionSuggestion: string; alternatives: string[]; ingredients: Ingredient[] };
type Plan = { planName: string; description: string; preview?: boolean; dailyMeals?: Record<"breakfast" | "lunch" | "dinner" | "snacks", MealItem[]>;
  weeklyVarietyNotes?: string; benefits?: string; nuances?: string;
  dayEstimate?: { kcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null; fibreG: number | null; keyMicronutrients: string[] };
  energy?: { carbPct: number; proteinPct: number; fatPct: number } | null };
type Pick = { id: string; type: string; title: string; summary: string | null; url: string; imageUrl: string | null; imageAlt: string | null; readingMinutes: number | null; topics: string[]; why: string; cardUrl?: string | null; pdfUrl?: string | null };
type Device = { source: string; device: string; organ: string; location: string | null; position: string | null; heartBpm: string | null;
  reportUrl: string | null; images: string[]; captions?: Array<string | null>; videos: string[]; audio: string[]; pdfs: string[]; values: Array<{ label: string; value: string }> };
type Param = { key: string; label: string; section: string; value: string; unit: string; level: string; bandLabel: string | null; text: string; explanation: string; reference: string; clean: boolean; detailed: boolean };
const SECTION_TITLE: Record<string, string> = { GROWTH: "Growth", VITALS: "Vitals", BLOOD: "Blood", EYE: "Vision", HEARING: "Hearing", DEVELOPMENT: "Development (autism screening)", BEHAVIOUR: "Attention and behaviour" };
// Sections that sit under an organ card; the rest get their own card.
const SECTION_ORGAN: Record<string, string> = { GROWTH: "ANTHROPOMETRY", VITALS: "VITALS", BLOOD: "VITALS", EYE: "EYE", HEARING: "ENT" };
const levelClass = (l: string) => (l === "atypical" ? "s-bad" : l === "borderline" ? "s-warn" : l === "typical" ? "s-ok" : "");
function ParamBlock({ ps, detailed }: { ps: Param[]; detailed: boolean }) {
  const list = ps.filter((p) => (detailed ? p.detailed : p.clean));
  if (!list.length) return null;
  if (!detailed) return <div className="remarks">{list.map((p) => (
    <p key={p.key}><b>{p.label}{p.bandLabel ? `: ${p.bandLabel}` : ""}.</b> {p.text || p.explanation}</p>))}</div>;
  return <table className="ptable"><tbody>{list.map((p) => (
    <tr key={p.key}><td>{p.label}<small>{p.reference}</small></td><td><b>{p.value}</b> {p.unit}</td><td className={levelClass(p.level)}>{p.bandLabel ?? ""}</td></tr>))}</tbody></table>;
}

type Habit = { letter: string; name: string; forChild: boolean; pick: Pick };
type Offer = { id: string; value: string; title: string; terms: string; forChild: string | null; until: string | null };
type Visa = { code: string; type: string; name: string; tagline: string; colour: string; status: string; valid: boolean; holder: string; school: string | null;
  issuedAt: number; expiresAt: number; partner: string; helpline: string; note: string; verifyUrl?: string; offers: Offer[]; invitations: number; signed?: boolean; regLabel?: string;
  partnerTagline?: string; services?: Array<{ name: string; description: string }>;
  intro?: { headline: string; lead: string; points: Array<{ title: string; body: string }>; facts: Array<{ stat: string; text: string }>; factsNote: string } | null;
  tiers?: Array<VisaTier>; upgrades?: Array<VisaTier>; wellnessPlan?: WellnessPlan | null };
type WellnessPlan = { id: string; name: string; items: Array<{ name: string; note: string }> };
type VisaTier = { type: string; name: string; tagline: string; colour: string; price?: number; priceLabel?: string; validityMonths?: number;
  unlocks?: { lifeRecord: boolean; wellnessPlan: boolean }; offers: Array<{ value: string; title: string }>; wellnessPlan?: WellnessPlan | null };
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export type Bundle = {
  child: { firstName: string; fullName: string; age: number | null; sex: string | null; classGrade: string | null; section: string | null; school: string | null;
    regNo?: string; regLabel?: string; regLink?: string };
  legacyResults?: LegacyReport | null;
  legacyRelease?: boolean;
  awaitingReview?: string[];
  legacyScreenedAt?: string | null;
  approved: boolean; approvedAt: number | null; team: string; helpline: string;
  nodes: Node[]; counts: { healthy: number; attention: number }; organs: OrganCard[];
  measurements: Array<{ region: string; value: number; interpretation: string | null }>;
  growth: { heightCm: number | null; weightKg: number | null; bmi: number | null; bmiCategory: string | null } | null;
  summary: string | null; goodNews: string[]; nextSteps: string[]; actions: Array<{ title: string; whatToDo: string; severity: string }>;
  followUp: { needed: boolean; when: string; reason: string } | null;
  clinic: { name: string; city: string; address: string; phone: string; bookingUrl: string } | null;
  access: { full: boolean; until: number | null; days: number };
  nutrition: Plan[]; atlas: { stories: Pick[]; practices: Pick[]; chapters: Pick[]; habits?: Habit[] } | null; visa: Visa | null;
  devices?: Device[];
  parameters?: Param[];
  about?: { headline: string; lead: string; ways: Array<{ title: string; body: string }> } | null;
  behaviour?: { results: Array<{ type: string; label: string; outcome: string[]; interpretation: string | null; level: string }>; interpretation: string | null } | null;
  privacy: { retention: string; rights: string; contact: { organisation: string; officer: string; email: string; phone: string } } | null;
  // After the doctor approves (server-gated); fourD only once the 4D lists are signed off.
  packageName?: string | null;
  validatedBy?: Array<{ lane: string; label: string; doctors: Array<{ name: string; qualification: string | null }> }>;
  ourDoctors?: Array<{ name: string; qualification: string | null }>;
  counsellingNote?: string | null;
  audiogram?: AudiogramData | null;
  oralPhotos?: Array<{ url: string; region: string | null }>;
  fourD?: FourDReport | null;
};
const docName = (d: { name: string; qualification: string | null }) => d.name + (d.qualification ? `, ${d.qualification}` : "");

const API = "";
const GROUP: Record<Ingredient["group"], [string, string]> = {
  carb: ["Carbs", "var(--c-carb)"], protein: ["Protein", "var(--c-protein)"], fat: ["Fat", "var(--c-fat)"], fibre: ["Fibre", "var(--c-fibre)"], micro: ["Vitamins & minerals", "var(--c-micro)"],
};
const ORGAN_ICON: Record<string, string> = { ANTHROPOMETRY: "ruler", EYE: "eye", ENT: "ear", DENTAL: "tooth", HEART: "heart", LUNGS: "lungs", SKIN: "skin", VITALS: "drop", DOCUMENTS: "doc" };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const date = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");
type Tab = "home" | "report" | "life" | "food" | "grow" | "care" | "therapy" | "me";
type Workshop = { id: string; audience: "parents" | "students"; title: string; subtitle: string; minutes: number; letters: Array<{ letter: string; word: string }>; description: string; url: string; meanings?: string[]; first?: string; source?: string };
type Open = { kind: "atlas" | "blog"; id: string } | { kind: "nutrition" } | { kind: "workshop"; w: Workshop } | null;

function Vitals({ b }: { b: Bundle }) {
  const g = b.growth;
  if (!g || (g.heightCm == null && g.weightKg == null)) return null;
  return (
    <div className="vitals">
      <div><Icon name="ruler" size={24} color="#5a4fcf" width={1.6} /><b>{g.heightCm != null ? `${g.heightCm} cm` : "–"}</b><span>Height</span></div>
      <div><Icon name="check" size={24} color="#5a4fcf" width={1.6} /><b>{g.bmi != null ? g.bmi.toFixed(1) : "–"}</b><span>BMI{g.bmiCategory ? ` · ${g.bmiCategory}` : ""}</span></div>
      <div><Icon name="ruler" size={24} color="#5a4fcf" width={1.6} /><b>{g.weightKg != null ? `${g.weightKg} kg` : "–"}</b><span>Weight</span></div>
    </div>
  );
}

const MEALS = ["breakfast", "lunch", "snacks", "dinner"] as const;
const firstSentence = (t: string | null | undefined) => (t ?? "").split(/(?<=[.!?])\s/)[0] ?? "";
const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

const seenKey = (token: string, what: string) => `skids.${what}.${token.slice(0, 8)}`;
const seen = (k: string) => { try { return !!localStorage.getItem(k); } catch { return false; } };
const markSeen = (k: string) => { try { localStorage.setItem(k, String(Date.now())); } catch { /* private mode */ } };
const disp = (t: string) => (/detected$/i.test(t) ? t : `${t} detected`);

/** The one next step for this child (follow-up with the Visa, else the first finding, else today's habit). */
function nextStep(b: Bundle, go: (t: Tab, organ?: string) => void, openIt: (o: Open) => void) {
  const name = b.child.firstName, attn = b.organs.filter((o) => o.detail);
  const offer = b.visa?.offers.find((o) => o.forChild) ?? b.visa?.offers[0];
  const habit = b.atlas?.habits?.find((h) => h.forChild) ?? b.atlas?.habits?.[0];
  if (b.visa && b.followUp?.needed && offer) return { tag: "Next for " + name, title: `Book the follow-up${b.followUp.when ? `, ${b.followUp.when.charAt(0).toLowerCase()}${b.followUp.when.slice(1)}` : ""}`,
    line: b.followUp.reason, sub: `${offer.value} ${offer.title}${offer.forChild ? ` · ${offer.forChild}` : ""}`, cta: `Use your ${b.visa.name}`, go: () => go("me") };
  if (attn[0]) return { tag: "Next for " + name, title: disp(attn[0].detail!.title), line: firstSentence(attn[0].todo), sub: "", cta: "See what to do", go: () => go("report", attn[0]!.organSystem) };
  if (habit) return { tag: `Today's habit · ${habit.letter}`, title: habit.name, line: `Small, daily and good for ${name}.`, sub: "", cta: "Try it today", go: () => openIt({ kind: "atlas", id: habit.pick.id }) };
  return null;
}
function NextCard({ n }: { n: NonNullable<ReturnType<typeof nextStep>> }) {
  return <section className="nextcard"><span>{n.tag}</span><h2>{n.title}</h2>{n.line && <p>{n.line}</p>}{n.sub && <small className="offerline">{n.sub}</small>}
    <button className="cta" onClick={n.go}>{n.cta} →</button></section>;
}


const media = (u: string) => (u.startsWith("/") ? API + u : u);
// Welch Allyn Spot: panels drawn from the device's own measurements (no thresholds added).
const SPOT_ROWS: Array<[string, string]> = [["SE", "Spherical equivalent (D)"], ["DS", "Sphere (D)"], ["DC", "Cylinder (D)"], ["Axis", "Axis (°)"], ["Pupil", "Pupil (mm)"]];
function SpotPanels({ d }: { d: Device }) {
  const v = new Map(d.values.map((x) => [x.label.toLowerCase().replace(/\s+/g, " ").trim(), x.value]));
  const get = (eye: "od" | "os", k: string) => v.get(`${eye} ${k.toLowerCase()}`) ?? null;
  const rows = SPOT_ROWS.filter(([k]) => get("od", k) != null || get("os", k) != null);
  if (!rows.length) return null;
  const num = (x: string | null) => (x == null || x === "" || Number.isNaN(Number(x)) ? null : Number(x));
  const od = num(get("od", "SE")), os = num(get("os", "SE"));
  const X = (x: number) => 20 + ((Math.max(-6, Math.min(6, x)) + 6) / 12) * 260;
  const result = d.values.find((x) => /^result$/i.test(x.label))?.value;
  const used = new Set(["result", ...rows.flatMap(([k]) => [`od ${k.toLowerCase()}`, `os ${k.toLowerCase()}`])]);
  const others = d.values.filter((x) => !used.has(x.label.toLowerCase().replace(/\s+/g, " ").trim()));
  return <div className="spot">
    <table className="spottab"><thead><tr><th /><th>Right eye (OD)</th><th>Left eye (OS)</th></tr></thead>
      <tbody>{rows.map(([k, label]) => <tr key={k}><td>{label}</td><td>{get("od", k) ?? "–"}</td><td>{get("os", k) ?? "–"}</td></tr>)}</tbody></table>
    {(od != null || os != null) && <figure className="spotscale"><svg viewBox="0 0 300 74" width="100%" role="img" aria-label="Where each eye's spherical equivalent sits">
      <line x1="20" y1="34" x2="280" y2="34" stroke="var(--line)" strokeWidth="6" strokeLinecap="round" />
      {[-6, -3, 0, 3, 6].map((t) => <g key={t}><line x1={X(t)} y1="40" x2={X(t)} y2="46" stroke="var(--muted)" /><text x={X(t)} y="58" textAnchor="middle" fontSize="9" fill="var(--muted)">{t > 0 ? `+${t}` : t}</text></g>)}
      <line x1={X(0)} y1="22" x2={X(0)} y2="46" stroke="var(--ink)" strokeWidth="1" />
      {od != null && <g><circle cx={X(od)} cy="34" r="6" fill="#1c6db0" /><text x={X(od)} y="17" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1c6db0">R {od}</text></g>}
      {os != null && <g><circle cx={X(os)} cy="34" r="6" fill="#d6408a" fillOpacity=".85" /><text x={X(os)} y="72" textAnchor="middle" fontSize="9" fontWeight="700" fill="#d6408a">L {os}</text></g>}
      <text x="20" y="10" fontSize="9" fill="var(--muted)">← short sight</text><text x="280" y="10" fontSize="9" textAnchor="end" fill="var(--muted)">long sight →</text>
    </svg><figcaption>{od != null && os != null ? `Difference between the eyes: ${Math.abs(od - os).toFixed(2)} D. ` : ""}Drawn from the Spot's measurements.</figcaption></figure>}
    {result && <div className={"spotres " + (/in range|pass/i.test(result) ? "ok" : "bad")}>{result}</div>}
    {others.length > 0 && <div className="dvals">{others.map((x, i) => <div key={i}><span>{x.label}</span><b>{x.value}</b></div>)}</div>}
  </div>;
}

// A recording's graph is the vendor's own page; it opens on tap, so the report stays light on a phone.
function Phonogram({ d }: { d: Device }) {
  const [show, setShow] = useState(false);
  const heart = d.organ === "HEART";
  return <div className="phonocard">
    <svg viewBox="0 0 240 46" width="100%" height="46" aria-hidden="true"><path d={heart
      ? "M0 23h20l4-14 4 28 4-14h30l3-9 3 18 3-9h30l4-14 4 28 4-14h30l3-9 3 18 3-9h30l4-14 4 28 4-14h20"
      : "M0 23q8-10 16 0t16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0"} fill="none" stroke="var(--brand)" strokeWidth="1.8" /></svg>
    <div className="between"><span>{heart ? "Heart sound graph" : "Breath sound graph"}{d.position ? ` · ${d.position}` : ""}</span>
      <button className="linkbtn" onClick={() => setShow(!show)}>{show ? "Hide" : "View graph"}</button></div>
    {show && <iframe className="phono" title={`${d.device} graph`} src={d.reportUrl!} />}
  </div>;
}
function DeviceBlock({ d }: { d: Device }) {
  return (
    <div className="device">
      <div className="eyebrow">From the {d.device}{d.position ? ` · ${d.location ?? ""} ${d.position}` : ""}</div>
      {d.images.length > 0 && <div className={d.images.length > 1 ? "dgrid" : ""}>{d.images.map((u, i) => <figure key={i} className="dfig"><img src={media(u)} alt={d.captions?.[i] ?? `${d.device} result`} loading="lazy" />{d.captions?.[i] && <figcaption>{d.captions[i]}</figcaption>}</figure>)}</div>}
      {d.reportUrl && d.source !== "welch_allyn" && <Phonogram d={d} />}

      {d.source === "welch_allyn" && <SpotPanels d={d} />}
      {(d.heartBpm || (d.values.length > 0 && d.source !== "welch_allyn")) && <div className="dvals">
        {d.heartBpm && <div><span>Heart rate</span><b>{d.heartBpm} bpm</b></div>}
        {d.source !== "welch_allyn" && d.values.map((x, i) => <div key={i}><span>{x.label}</span><b>{x.value}</b></div>)}</div>}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {d.pdfs.map((u, i) => <a key={i} className="link" href={media(u)} target="_blank" rel="noreferrer">Device report (PDF) ↗</a>)}
        {d.reportUrl && <a className="link" href={d.reportUrl} target="_blank" rel="noreferrer">Open full screen ↗</a>}
      </div>
    </div>
  );
}

function BehaviourCard({ b }: { b: Bundle }) {
  const bh = b.behaviour;
  if (!bh || !bh.results.length) return null;
  return <article className="flow" id="f-BEHAVIOUR">
    <header><div className="tile"><Icon name="check" size={18} color="#fff" width={1.9} /></div><h3>Behaviour & learning</h3>
      <span className={bh.results.some((r) => r.level === "atypical" || r.level === "borderline") ? "pill bad" : "pill ok"}>{bh.results.some((r) => r.level === "atypical" || r.level === "borderline") ? "Needs attention" : "Healthy"}</span></header>
    <p className="found">From the questionnaires you answered about {b.child.firstName}. A screen, not a diagnosis.</p>
    {bh.results.map((r) => <div key={r.type} className={"bres lv-" + r.level}><span className="bhead">{bhvIcon(r.type) && <img src={bhvIcon(r.type)!} alt="" width="18" height="18" />}{r.label}</span><b>{r.outcome.join("; ")}</b>{r.interpretation && <p>{r.interpretation}</p>}</div>)}
    {bh.interpretation && <div className="interp"><Icon name="heart" size={18} color="#1c6db0" /><div><span>Psychologist interpretation</span><b>{bh.interpretation}</b></div></div>}
  </article>;
}

function LegacySpot(_p: { report?: LegacyReport | null }) {
  return null;
}

export function Report({ b, go, openIt, print = false }: { print?: boolean; b: Bundle; go: (t: Tab) => void; openIt: (o: Open) => void }) {
  const behaviour = b.organs.find((o) => o.organSystem === "BEHAVIORAL");
  const [view, setView] = useState<"clean" | "detailed">(() => { try { return localStorage.getItem("skids.view") === "detailed" ? "detailed" : "clean"; } catch { return "clean"; } });
  const pick = (v: "clean" | "detailed") => { setView(v); try { localStorage.setItem("skids.view", v); } catch { /* private mode */ } };
  const detailed = view === "detailed";
  const params = b.parameters ?? [];
  const organKeys = new Set(b.organs.map((o) => o.organSystem));
  const ownSections = [...new Set(params.map((p) => p.section))].filter((sct) => !SECTION_ORGAN[sct] || !organKeys.has(SECTION_ORGAN[sct]));
  const story = b.atlas?.stories[0] ?? b.atlas?.chapters[0], practice = b.atlas?.practices[0];
  return <>
    <div className="seg" role="tablist" aria-label="Report version">
      <button role="tab" aria-selected={!detailed} onClick={() => pick("clean")}>Summary report</button>
      <button role="tab" aria-selected={detailed} onClick={() => pick("detailed")}>Detailed report</button>
    </div>
    {b.legacyRelease && <div className="card" style={{ display: "grid", gap: 4 }}>
      <span className="muted">Validated by <b style={{ color: "var(--ink)" }}>{(b.validatedBy ?? []).flatMap(l => l.doctors.map(docName)).join("; ") || b.team}</b> · {date(b.approvedAt)}</span>
      {(b.awaitingReview ?? []).length > 0 && <span className="muted">{(b.awaitingReview ?? []).map(l => l === "behavioural" ? "Behaviour & learning" : (l[0] ?? "").toUpperCase() + l.slice(1)).join(" and ")}: Awaiting review — added here once the doctor signs.</span>}
    </div>}
    {b.approved && <p className="muted">{SCREENING_FINDINGS_NOTE}</p>}
    {b.helpline && <p className="muted" style={{ textAlign: "center" }}>Questions about this report? Call <a href={helplineTel(b.helpline)}>{b.helpline}</a></p>}
    {(!detailed || print) && (() => {
      const n = nextStep(b, go, openIt), attn = b.organs.filter((o) => o.detail);
      const L = b.nodes.filter((x) => x.side === "L"), R = b.nodes.filter((x) => x.side === "R");
      const organFor = (id: string) => ({ eyes: "EYE", ears: "ENT", dental: "DENTAL", throat: "DENTAL", heart: "HEART", lungs: "LUNGS", skin: "SKIN", blood: "VITALS", growth: "ANTHROPOMETRY" } as Record<string, string>)[id];
      const jump = (organ?: string) => organ && document.getElementById("f-" + organ)?.scrollIntoView({ block: "start", behavior: "smooth" });
      const chip = (x: Node) => <button key={x.id} className="chipbtn" onClick={() => jump(organFor(x.id))}><b>{x.label}</b>
        <small className={x.status === "healthy" ? "s-ok" : "s-bad"}><Icon name={x.status === "healthy" ? "check" : "alert"} size={11} width={2.4} />{x.status === "healthy" ? "All good" : "Needs attention"}</small></button>;
      return <>
        {n && <NextCard n={n} />}
        {attn.length > 0 && <section className="block"><h3 className="bt">Needs attention</h3>{attn.map((o) => <button key={o.organSystem} className="attn" onClick={() => jump(o.organSystem)}>
          <div className="between"><b>{disp(o.detail!.title)}</b><span className="datechip">{date(b.approvedAt)}</span></div>
          <p>{firstSentence(o.todo) || firstSentence(o.meaning) || firstSentence(o.detail!.body) || (o.guide?.nurture[0] ? `${o.guide.nurture[0].title}.` : "")}</p><span className="go">See what to do ›</span></button>)}</section>}
        {b.nodes.length > 0 && <section className="block tint-report"><h3 className="bt">At a glance</h3>
          <div className="map"><div className="labels">{L.map(chip)}</div><BodyFigure nodes={b.nodes} sex={b.child.sex} onPick={(id) => jump(organFor(id))} /><div className="labels">{R.map(chip)}</div></div>
          <div><div className="split"><i style={{ flex: b.counts.healthy, background: "#7fd1a0" }} /><i style={{ flex: b.counts.attention, background: "#f08b8b" }} /></div>
            <div className="split-key"><span>{b.counts.healthy} healthy</span><span>{b.counts.attention} need attention</span></div></div></section>}
        <WholeChild name={b.child.firstName} behaviour={!!b.behaviour} />
      </>;
    })()}
    {(!detailed || print) && <div className="paper">
      <div className="hey">{b.child.firstName}'s health report</div>
      {b.summary && <p style={{ fontSize: 15, lineHeight: 1.5, whiteSpace: "pre-line" }}>{b.summary}</p>}
      {b.organs.filter((o) => o.organSystem !== "BEHAVIORAL" && !o.awaitingReview).map((o) => {
        const ps = params.filter((p) => SECTION_ORGAN[p.section] === o.organSystem && p.clean);
        const attention = !!o.detail, g = o.guide;
        return <article className="flow" id={"f-" + o.organSystem} key={o.organSystem}>
          <header><div className="tile"><Icon name={ORGAN_ICON[o.organSystem] ?? "check"} size={18} color="#fff" width={1.9} /></div><h3>{o.title}</h3>
            <span className={attention ? "pill bad" : "pill ok"}>{attention ? "Needs attention" : "Healthy"}</span></header>
          {/* 1 · what was found, against the usual range */}
          {attention && (o.checked ?? []).some((x) => x.info)
            ? (o.checked ?? []).filter((x) => x.info).map((x) => <p className="found" key={x.name}><b>{x.title} detected.</b> {x.info}</p>)
            : attention ? <p className="found"><b>{/detected$/i.test(o.detail!.title) ? o.detail!.title : `${o.detail!.title} detected`}.</b> {o.meaning ?? o.detail!.body}</p>
            : <p className="found">{ps.length ? "" : `${b.child.firstName}'s ${o.title.toLowerCase()} check showed nothing of concern.`}</p>}
          {ps.length > 0 && <div className="bignums">{ps.map((p) => <div key={p.key} className={"bignum lv-" + p.level}>
            <span>{p.label}</span>{/^-?\d/.test(p.value)
              ? <><b>{p.value}<small>{p.unit}</small></b>{p.bandLabel && <em>{p.bandLabel}</em>}</>
              : <b className="word">{p.bandLabel ?? p.value}</b>}{p.text && <p>{p.text}</p>}</div>)}</div>}
          {(o.checked?.length ?? 0) > 0 && <div className="checked"><span>Checked for</span><ul>{o.checked!.map((x) => <li key={x.name} className={x.status}>{x.status === "found" ? "!" : "✓"} {x.name}</li>)}</ul></div>}
          {/* 2 · the wonder */}
          {g?.wonder && <div className="wow"><span>Did you know?</span><b>{g.wonder.n} {g.wonder.u}.</b> {g.wonder.f}</div>}
          {b.legacyRelease && !g?.wonder && <div className="wow"><span>Did you know?</span>{o.about}</div>}
          {/* 3 · how common */}
          {o.howCommon && !(o.checked ?? []).some((x) => x.info) && <div className="common"><span>How common</span>{o.howCommon}</div>}
          {/* 4 · what to do */}
          {(o.todo || (g?.nurture.length ?? 0) > 0) && <div className="todo"><span>{attention ? "What you can do" : "Keep it healthy"}</span>
            {attention && o.todo && <p>{o.todo}</p>}
            <ul>{(g?.nurture ?? []).slice(0, attention ? 2 : 3).map((n, i) => <li key={i}><b>{n.title}.</b> {n.body}</li>)}</ul></div>}
          {attention && (g?.ask.length ?? 0) > 0 && <details className="more"><summary>See the doctor sooner if…</summary><ul>{g!.ask.map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
          {g?.atAge && <details className="more"><summary>At {g.atAge.label}: {g.atAge.title}</summary><p>{g.atAge.body}</p></details>}
          {o.story ? <button className="story" onClick={() => openIt({ kind: "atlas", id: o.story!.id })}>{o.story.imageUrl && <img src={o.story.imageUrl} alt="" loading="lazy" />}<div><span>A familiar moment</span><b>{o.story.title}</b></div></button>
            : g && <button className="link" onClick={() => openIt({ kind: "atlas", id: g.chapterId })}>Read: {g.chapterTitle} →</button>}
          {b.legacyRelease && o.organSystem === "EYE" && <LegacySpot report={b.legacyResults} />}
          {o.doctor && <div className="interp"><Icon name="heart" size={18} color="#1c6db0" /><div><span>Doctor interpretation</span><b>{o.doctor}</b></div></div>}
        </article>;
      })}
      {ownSections.map((sct) => <div className="organ" key={sct}><div className="organ-h"><h3>{SECTION_TITLE[sct] ?? sct}</h3></div><ParamBlock ps={params.filter((p) => p.section === sct)} detailed={false} /></div>)}
      <BehaviourCard b={b} />
      {b.nutrition[0] && <button className="next" onClick={() => openIt({ kind: "nutrition" })}><span>Nutrition</span><b>{b.nutrition[0].planName}</b><small>{b.nutrition[0].description}</small></button>}
      {(story || practice) && <button className="next" onClick={() => go("grow")}><span>Health education and habits</span><b>{[story?.title, practice?.title].filter(Boolean).join(" · ")}</b>
        {(b.atlas?.habits ?? []).some((h) => h.forChild) && <small>HABITS for {b.child.firstName}: {b.atlas!.habits!.filter((h) => h.forChild).map((h) => h.name).join(", ")}</small>}</button>}
      {b.visa && <button className="next" onClick={() => go("me")} style={{ borderColor: b.visa.colour }}><span>{b.visa.name}</span><b>Keep {b.child.firstName} healthy all year</b><small>See what the card gives your family →</small></button>}
      <div style={{ textAlign: "center", fontFamily: "var(--display)" }}>From the {b.team}</div>
    </div>}
    {(detailed || print) && <>
    <div className="paper">
      <div className="hey">Hey! This is my overall health report.</div>
      <div className="idrow"><div>Name<b>{b.child.firstName}</b></div><div>Age<b>{b.child.age != null ? `${b.child.age} yrs` : "–"}</b></div>
        <div>Class<b>{[b.child.classGrade, b.child.section].filter(Boolean).join(" ") || "–"}</b></div>{b.packageName && <div>Package<b>{b.packageName}</b></div>}{b.visa ? <div>Card<b style={{ color: b.visa.colour }}>{b.visa.name}</b></div> : <div>Validated<b>{date(b.approvedAt)}</b></div>}</div>
      <div className="panel">
        <h3>Physical Screening</h3>
        <div className="between muted"><span>Validated on<br /><b style={{ color: "var(--ink)" }}>{date(b.approvedAt)}</b></span><span style={{ textAlign: "right" }}>Validated by<br />{(b.validatedBy?.length ?? 0) > 0
          ? b.validatedBy!.map((l) => <b key={l.lane} style={{ color: "var(--ink)", display: "block" }}>{l.label}: {l.doctors.map(docName).join("; ")}</b>)
          : <b style={{ color: "var(--ink)" }}>{b.team}</b>}</span></div>
        <div style={{ justifySelf: "center" }}><BodyFigure nodes={b.nodes} sex={b.child.sex} /></div>
        <Vitals b={b} />
      </div>
      {behaviour && <div className="panel"><h3>Behavioural Assessment</h3>{behaviour.items.map((i, k) => <div key={k} className="between"><span>{i.region}</span><b className={i.severity === "normal" ? "s-ok" : "s-bad"}>{i.finding}</b></div>)}</div>}
    </div>
    <nav className="exam-tabs" aria-label="Exam data">{b.organs.filter((o) => o.organSystem !== "BEHAVIORAL" && !o.awaitingReview).map((o) => (
      <button key={o.organSystem} onClick={() => document.getElementById("o-" + o.organSystem)?.scrollIntoView({ block: "start", behavior: "smooth" })}>
        {o.title}{o.status === "normal" ? " ✓" : ""}</button>))}</nav>
    <div className="paper">
      {b.organs.filter((o) => o.organSystem !== "BEHAVIORAL" && !o.awaitingReview).map((o) => (
        <div className="organ" id={"o-" + o.organSystem} key={o.organSystem}>
          <div className="organ-h"><div className="tile"><Icon name={ORGAN_ICON[o.organSystem] ?? "check"} size={20} color="#fff" width={1.9} /></div><h3>{o.title}</h3>{b.legacyRelease && <span className={o.detail ? "pill bad" : "pill ok"}>{o.detail ? "Needs attention" : "Healthy"}</span>}</div>
          {o.about && <p>{o.about}</p>}
          {(o.checked?.length ?? 0) > 0 && <div className="checked"><span>Checked for{o.packageName ? ` · ${o.packageName} package` : ""}</span><ul>{o.checked!.map((x) => <li key={x.name} className={x.status}>{x.status === "found" ? "!" : "✓"} {x.name}</li>)}</ul></div>}
          {(o.checked ?? []).filter((x) => x.info).map((x) => <div className="detected" key={"i" + x.name}><b>{x.title} detected</b>{x.info}</div>)}
          {o.dental && <div className="panel" style={{ gap: 12 }}>
            <DentalChart teeth={o.dental.teeth} quadrants={o.dental.quadrants} />
            <div className="between"><span>DMFT index</span><b className={o.dental.dmft ? "s-bad" : "s-ok"}>{o.dental.dmft}{o.dental.dmftMilk ? ` · milk teeth ${o.dental.dmftMilk}` : ""}</b></div>
            <div className="between"><span>Gingivitis</span><b className={o.dental.gingivitis === "Absent" ? "s-ok" : "s-bad"}>{o.dental.gingivitis}</b></div>
          </div>}
          {(o.checked ?? []).some((x) => x.info) ? null : o.detail ? <div className="detected"><b>{/detected$/i.test(o.detail.title) ? o.detail.title : `${o.detail.title} detected`}</b>{o.detail.body}</div>
            : <div className="healthy"><Icon name="check" size={18} color="#1d8b3f" width={2.2} />Healthy</div>}
          {o.items.filter((i) => /\d/.test(i.finding) || i.severity !== "normal").length > 0 && <div className="muted">{o.items.filter((i) => /\d/.test(i.finding) || i.severity !== "normal").map((i) => `${i.region}: ${i.finding}`).join(" · ")}</div>}
          {o.organSystem === "DENTAL" && (b.oralPhotos?.length ?? 0) > 0 && <div className="panel" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))" }}>
            {b.oralPhotos!.map((p, i) => <img key={i} src={API + p.url} alt={p.region ?? "Oral photo"} loading="lazy" style={{ width: "100%", borderRadius: 10 }} />)}</div>}
          {o.organSystem === "ENT" && b.audiogram && <div className="panel"><h3>Hearing test</h3><Audiogram data={b.audiogram} /></div>}
          {(b.legacyRelease ? [] : b.devices ?? []).filter((d) => d.organ === o.organSystem || (d.organ !== "EYE" && o.organSystem === "VITALS" && !b.organs.some((x) => x.organSystem === d.organ))).map((d, i) => <DeviceBlock key={i} d={d} />)}
          <ParamBlock ps={params.filter((p) => SECTION_ORGAN[p.section] === o.organSystem)} detailed />
          {b.legacyRelease && o.organSystem === "EYE" && <LegacySpot report={b.legacyResults} />}
          {o.doctor && <div className="interp"><Icon name="heart" size={18} color="#1c6db0" /><div><span>Doctor interpretation</span><b>{o.doctor}</b></div></div>}
          {b.legacyRelease && <>
            <div className="wow"><span>Did you know?</span>{o.guide?.wonder ? <>{o.guide.wonder.n} {o.guide.wonder.u}. {o.guide.wonder.f}</> : o.about}</div>
            {(o.todo || o.guide?.nurture.length) ? <div className="todo"><span>What you can do</span>{o.todo && <p style={{whiteSpace:"pre-line"}}>{o.todo}</p>}<ul>{(o.guide?.nurture ?? []).map(n => <li key={n.title}><b>{n.title}.</b> {n.body}</li>)}</ul></div> : null}
            {(o.guide?.ask.length ?? 0) > 0 && <details><summary>See the doctor sooner if…</summary><ul>{o.guide!.ask.map(x => <li key={x}>{x}</li>)}</ul></details>}
            {o.guide?.atAge && <details><summary>At {o.guide.atAge.label}: {o.guide.atAge.title}</summary><p>{o.guide.atAge.body}</p></details>}
            {o.guide && <button className="link" onClick={() => openIt({kind:"atlas", id:o.guide!.chapterId})}>Read: {o.guide.chapterTitle} →</button>}
          </>}
          {o.method && <div className="method">Method: {o.method}</div>}
        </div>))}
      {ownSections.map((sct) => <div className="organ" id={"o-" + sct} key={sct}><div className="organ-h"><h3>{SECTION_TITLE[sct] ?? sct}</h3></div>
        <p>{params.find((p) => p.section === sct && p.explanation)?.explanation}</p><ParamBlock ps={params.filter((p) => p.section === sct)} detailed /></div>)}
      {b.audiogram && !b.organs.some((o) => o.organSystem === "ENT") && <div className="organ"><div className="organ-h"><h3>Hearing test</h3></div><Audiogram data={b.audiogram} /></div>}
      {b.fourD && <div className="organ"><div className="organ-h"><h3>4D health check (defects, delay, disability, deficiency)</h3></div><FourDSummary report={b.fourD} /></div>}
      <BehaviourCard b={b} />
      {(b.legacyRelease ? [] : b.devices ?? []).filter((d) => !b.organs.some((o) => o.organSystem === d.organ || (d.organ !== "EYE" && o.organSystem === "VITALS"))).length > 0 &&
        <div className="organ"><div className="organ-h"><h3>Device results</h3></div>
          {(b.legacyRelease ? [] : b.devices ?? []).filter((d) => !b.organs.some((o) => o.organSystem === d.organ || (d.organ !== "EYE" && o.organSystem === "VITALS"))).map((d, i) => <DeviceBlock key={i} d={d} />)}</div>}
    </div>
    <div className="paper">
      <div style={{ fontSize: 13.5 }}><b>Note</b><br />1. Results to be clinically correlated.<br />2. A screening is a first check, not a diagnosis.</div>
      <div className="instr"><b>Important instructions.</b> Results relate to the screening done on the day. Screening helps a doctor reach a diagnosis and does not replace one. Not valid for medico-legal purposes.</div>
      {(b.ourDoctors?.length ?? 0) > 0 && <div style={{ fontSize: 13.5 }}><b>Our doctors</b><br />{b.ourDoctors!.map((d) => <span key={d.name} style={{ display: "block" }}>{docName(d)}</span>)}</div>}
      {b.counsellingNote && <div style={{ fontSize: 13.5 }}>{b.counsellingNote}</div>}
      {b.privacy && <div className="muted">{b.privacy.retention} {b.privacy.rights} Contact: {b.privacy.contact.email}</div>}
      <div style={{ textAlign: "center", fontFamily: "var(--display)" }}>From the {b.team}</div>
      <div className="muted" style={{ textAlign: "center" }}>** End of report **</div>
    </div>
    </>}
  </>;
}


function WholeChild({ name, behaviour }: { name: string; behaviour: boolean }) {
  return <section className="block card" aria-label="Why SKIDS looks at the whole child">
    <h3 className="bt">Why SKIDS looks at the whole child</h3>
    <p>A child is not a one-time fever or cough. A child is many organs working and growing together — the foundation of a healthy adult. Most childhood conditions are silent, and a quick visit for today's complaint rarely finds them.</p>
    <p>So we carefully examine every organ, with the breadth and depth of a full check, as accurately and safely as we can. And we don't stop at a finding: we bring you, and {name}'s teachers, into the care — with information curated for your child and simple practices, habits and nutrition you can make part of everyday life.</p>
    <p>Every kid is smart and super — the S in SKIDS: <b>Smart Super Kids</b>. Helping them reach their full potential is our responsibility as adults. That is SKIDS.</p>
    {behaviour && <p>Because you chose behavioural screening, {name}'s behaviour and learning were checked too.</p>}
  </section>;
}

/** Tabs the report can jump to, mapped onto the portal's sub-tabs. */
export type ReportDestination = 'reports' | 'liferecord' | 'growth' | 'care' | 'goldvisa';
const TAB_MAP: Record<Tab, ReportDestination> = {
  home: 'reports', report: 'reports', life: 'liferecord', food: 'growth',
  grow: 'growth', care: 'care', therapy: 'care', me: 'goldvisa',
};

/** The Leap-style report experience, hosted inside the portal's reports sub-tab. */
export function LeapReportView({ bundle, onNavigate, loadAtlasItem }: {
  bundle: Bundle;
  onNavigate: (tab: ReportDestination) => void;
  loadAtlasItem?: (id: string) => Promise<AtlasItemDetailResponse>;
}) {
  const [atlasId, setAtlasId] = useState<string | null>(null);
  const go = (t: Tab) => onNavigate(TAB_MAP[t]);
  const openIt = (o: Open) => {
    if (o?.kind === 'nutrition') onNavigate('growth');
    else if (o?.kind === 'atlas' && loadAtlasItem) { setAtlasId(o.id); window.scrollTo(0, 0); }
  };
  const back = useCallback(() => setAtlasId(null), []);
  const toMembership = useCallback(() => { setAtlasId(null); onNavigate('goldvisa'); }, [onNavigate]);
  if (atlasId && loadAtlasItem) {
    return (
      <div className="leap-parent">
        <div className="app">
          <main style={{ paddingBottom: 24 }}>
            <AtlasReader id={atlasId} age={bundle.child.age} back={back} loadItem={loadAtlasItem} onLibraryPreview={toMembership} />
          </main>
        </div>
      </div>
    );
  }
  return (
    <div className="leap-parent">
      <div className="app">
        <main style={{ paddingBottom: 24 }}>
          <Report b={bundle} go={go} openIt={openIt} />
        </main>
      </div>
    </div>
  );
}
