/**
 * Leap → 4D (WP 0): turns what a Leap screening holds (organs examined, the doctor's findings, questionnaire
 * outcomes) into SKIDS Screen V3's 4D report (52 conditions, ICD-10; four-d-mapping.ts, imported unchanged).
 *
 * PENDING SKIDS DOCTOR SIGN-OFF: the condition list, the finding list and every line of the mapping below.
 * Until then the 4D result is shown to staff only, never to families or schools.
 *
 * Rules (conservative on purpose):
 * - A condition is "absent" only if an organ that can show it was examined; otherwise "not screened".
 * - Behaviour and learning conditions count as screened only when their own questionnaire was answered.
 * - A finding the mapping does not know is listed in `unmapped` (for the doctor), never guessed.
 */
import { computeFourDReport, FOUR_D_CONDITIONS, type FourDReport } from "./four-d-mapping";
import { getChipById, getChipsForModule } from "./annotations";
import type { ModuleType, Observation } from "./types";

/** Leap organ system examined → the V3 modules whose 4D conditions that examination can rule in or out. */
export const ORGAN_MODULES: Record<string, ModuleType[]> = {
  EYE: ["vision", "eyes_external"],
  ENT: ["ear", "nose", "throat"],
  EAR: ["ear"],
  HEARING: ["hearing"],
  DENTAL: ["dental"],
  THROAT: ["throat"],
  HEART: ["cardiac", "vitals"],
  CARDIOPULMONARY: ["cardiac", "pulmonary", "vitals"],
  LUNGS: ["pulmonary", "respiratory"],
  RESPIRATORY: ["respiratory"],
  ABDOMINAL: ["abdomen"],
  SKIN: ["skin"],
  HAIR: ["hair"],
  ANTHROPOMETRY: ["height", "weight"],
  // Government modules from the nurse app (wave 2, stream C).
  NECK: ["neck"], NAILS: ["nails"], NOSE: ["nose"], LYMPH: ["lymph"], POSTURE: ["posture"], MOTOR: ["motor"],
  GENERAL_APPEARANCE: ["general_appearance"],
  // Records the nurse keeps (not diagnoses): their finding ids count as recorded (LeapScreeningFacts.recordedFindingIds).
  DIET: ["nutrition_intake"], INTERVENTIONS: ["intervention"], IMMUNISATION: ["immunization"],
  // VITALS and NUTRITION examine nothing a 4D condition is sourced from on their own; their findings still count.
};

/** Organs whose doctor exam items are V3's own findings (one item per finding): organ → V3 module. */
export const FOURD_EXAM_ORGANS: Record<string, ModuleType> = {
  NECK: "neck", NAILS: "nails", NOSE: "nose", LYMPH: "lymph", POSTURE: "posture", MOTOR: "motor", GENERAL_APPEARANCE: "general_appearance",
};
/** "Nothing found" items of a V3 module ("Neck normal", "Well-nourished"), which are not findings to confirm. */
export const isNormalChip = (c: { id: string; category: string }) => c.category === "general" || c.id === "ga1";
/** The findings a doctor can confirm for a V3 module (its list without the "nothing found" items). */
export const abnormalChips = (m: ModuleType) => getChipsForModule(m).filter((c) => !isNormalChip(c));
/** V3 modules whose finding labels the doctor may pick in Leap (the government modules and hair). */
const GENERATED_FROM: ModuleType[] = ["hair", "neck", "nails", "nose", "lymph", "posture", "motor", "general_appearance", "abdomen"];
/** label → [id], generated from V3's list (annotations.ts), not retyped. */
export const V3_LABEL_FINDINGS: Record<string, string[]> = Object.fromEntries(GENERATED_FROM.flatMap((m) => getChipsForModule(m).map((c) => [c.label, [c.id]])));

/** A Leap finding label (doctor diagnosis, or the exam item marked Review) → V3 finding ids. [] = no 4D meaning. */
export const LABEL_FINDINGS: Record<string, string[]> = {
  ...V3_LABEL_FINDINGS, // Leap's own entries below win where a label is shared (tested to agree)
  "Hair colour / texture": [],
  // Hair
  "Dandruff (seborrhoeic)": ["h3"], "Pediculosis capitis (head lice)": ["h2"], "Tinea capitis": ["h5"], "Alopecia areata": ["h4"],
  "Dry scalp": [], "Folliculitis": [], "No scalp abnormality": ["h1"], "Infestation": ["h2"], "Hair loss": ["h4"], "Scalp": [],
  // Skin
  "Atopic dermatitis (eczema)": ["s6"], "Tinea corporis (ringworm)": ["s3"], "Scabies": ["s4"], "Impetigo": ["s5"], "Contact dermatitis": ["s2"],
  "Urticaria": ["s2"], "Molluscum contagiosum": [], "Pityriasis alba": [], "No skin abnormality": ["s1"],
  "Lesion / rash": ["s2"], "Distribution / extent": [], "Pigment / pallor": ["ga3"],
  // Eye (refractive error → reduced acuity → V3/RBSK "vision impairment": for sign-off)
  "Refractive error — myopia": ["v9"], "Refractive error — hyperopia": ["v9"], "Refractive error — astigmatism": ["v9"],
  "Allergic conjunctivitis": ["ee3"], "Infective conjunctivitis": ["ee3"], "Strabismus (squint)": ["v7"], "Stye (hordeolum)": ["ee10"],
  "Leukocoria — urgent referral": ["v4"], "Vitamin A deficiency (Bitot spots)": ["ga16"], "No ocular abnormality": [],
  "Vision / acuity": ["v9"], "Red reflex": ["v2"], "Ocular alignment": ["v7"], "Pupils": ["v10"], "External / conjunctiva": [],
  // Ear, nose, throat
  "Impacted cerumen (wax)": ["e7"], "Acute otitis media": ["e3"], "Otitis media with effusion": ["e5"], "Otitis externa": ["e8"],
  "Tympanic membrane perforation": ["e6"], "No aural abnormality": ["e1"], "Allergic rhinitis": ["no2"], "Acute rhinosinusitis": ["no2"],
  "Epistaxis": ["no6"], "Adenoid hypertrophy": [], "No ENT abnormality": [],
  "Ear canal / cerumen": ["e7"], "Tympanic membrane": ["e2"], "Nose / rhinitis": ["no2"], "Oropharynx / tonsils": ["th2"],
  "Acute pharyngitis (viral)": ["th4"], "Acute tonsillitis (bacterial)": ["th3"], "Tonsillar hypertrophy": ["th2"], "Oral candidiasis": ["d8"],
  "No throat abnormality": ["th1"], "Tonsils": ["th2"], "Pharynx": ["th4"],
  // Hearing
  "Conductive hearing loss — suspected": ["hr3"], "Sensorineural hearing loss — suspected": ["hr3"], "Cerumen-related hearing reduction": ["e7"],
  "Normal hearing screen": ["hr1"], "Hearing screen": ["hr3"],
  // Dental
  "Dental caries": ["d2"], "Plaque / poor oral hygiene": [], "Gingivitis": ["d5"], "Malocclusion": ["d4"], "Fluorosis": ["d12"],
  "Retained deciduous tooth": [], "No dental abnormality": ["d1"],
  "Caries": ["d2"], "Gingiva / periodontal": ["d5"], "Oral hygiene / plaque": [], "Occlusion / alignment": ["d4"],
  // Heart and lungs (an unspecified or pathological murmur → V3 "heart murmur" → congenital heart suspected)
  "Innocent (functional) murmur": ["ca7"], "Pathological murmur — refer for echo": ["ca2", "vt3"], "Suspected congenital heart disease": ["vt3"],
  "Suspected rheumatic heart disease": ["ca2"], "Arrhythmia — refer": ["vt5"], "No cardiac abnormality": ["ca1"],
  "Rate & rhythm": ["vt5"], "Heart sounds / murmur": ["vt3"],
  "Bronchial asthma / reactive airway": ["r2"], "Lower respiratory tract infection": ["r3"], "Upper respiratory tract infection": [],
  "Wheeze — for review": ["r2"], "Crackles — for review": ["r3"], "No respiratory abnormality": ["r1"], "No cardiopulmonary abnormality": [],
  "Breath sounds": [], "Added sounds": [], "Respiratory effort": [],
  // Abdomen
  "Functional abdominal pain": [], "Constipation": [], "Umbilical hernia": ["ab3"], "Hepatosplenomegaly — refer": ["ab5", "ab6"],
  "No abdominal abnormality": ["ab1"], "Inspection / distension": ["ab2"], "Organomegaly": ["ab5"], "Hernia / umbilicus": ["ab3"], "Tenderness": ["ab7"],
  // Vitals
  "Fever": [], "Tachycardia": ["vt2"], "Hypoxia — refer": [], "Hypertension — repeat and refer": [], "Vitals within normal limits": ["vt1"],
  "Temperature": [], "Heart rate": [], "SpO₂": [], "Blood pressure": [],
  // Growth and nutrition
  "Normal growth for age": [], "Underweight (low weight-for-age)": ["ga2"], "Stunting (low height-for-age)": ["ga10"],
  "Wasting (low weight-for-height)": ["ga15"], "Severe acute malnutrition — urgent": ["ga14"], "Overweight": [], "Obesity": ["ga11"],
  "Growth for age": [],
  "Iron-deficiency anaemia — suspected": ["ga3"], "Anaemia — confirm and treat": ["ga3"], "Vitamin A deficiency": ["ga16"],
  "Vitamin D deficiency (rickets signs)": ["ga16"], "Protein-energy malnutrition": ["ga2"], "Nutritional status adequate": [],
};

/** Questionnaire type → the V3 findings it can assess (screened), and the finding(s) a positive outcome means. */
const QUESTIONNAIRE: Record<string, { assesses: string[]; positive: (outcome: string) => string[] }> = {
  ADHD: { assesses: ["n3", "n4"], positive: (o) => /combined/i.test(o) ? ["n3", "n4"] : /hyperactive/i.test(o) ? ["n3"] : ["n4"] },
  PERFORMANCE: { assesses: ["n4"], positive: () => ["n4"] },
  AUTISM: { assesses: ["n9"], positive: () => ["n9"] },
  ANXIETY: { assesses: ["n11"], positive: () => ["n11"] },
  DEPRESSION: { assesses: ["n12"], positive: () => ["n12"] },
  ODD: { assesses: ["n13"], positive: () => ["n13"] },
  CONDUCT_DISORDER: { assesses: ["n14"], positive: () => ["n14"] },
  EMOTIONAL_AND_BEHAVIORAL: { assesses: ["n16"], positive: () => ["n16"] },
  INTERNET_ADDICTION: { assesses: ["n20"], positive: () => ["n20"] },
  DYSLEXIA_1: { assesses: ["n17"], positive: () => ["n17"] }, DYSLEXIA_2: { assesses: ["n17"], positive: () => ["n17"] },
  DYSCALCULIA_1: { assesses: ["n18"], positive: () => ["n18"] }, DYSCALCULIA_2: { assesses: ["n18"], positive: () => ["n18"] },
  DYSGRAPHIA_1: { assesses: ["n19"], positive: () => ["n19"] }, DYSGRAPHIA_2: { assesses: ["n19"], positive: () => ["n19"] },
  // DEVELOPMENTAL_DELAY "Needs Review" does not say which delay: left to the doctor (shows in `unmapped`).
};
/** Screen-negative or not scoreable outcomes ("No risk…", "Low risk…", "Minimal…", "Appears to meet…", "No … cut off…"). */
const NEGATIVE = /^(no |low |minimal|appears to meet)/i;

export type LeapScreeningFacts = {
  child: { id: string; name: string; dob: string };
  organsExamined: string[];
  findingLabels: string[];
  questionnaires: Array<{ type: string; outcome: string }>;
  /** Facts the nurse records (immunisation status, interventions given, diet): V3 finding ids, not diagnoses. */
  recordedFindingIds?: string[];
};
export type LeapFourD = FourDReport & { unmapped: string[]; pendingSignOff: true };

export function fourDForLeap(f: LeapScreeningFacts, screenerName = "SKIDS"): LeapFourD {
  const chips = new Set<string>(), unmapped: string[] = [];
  for (const label of f.findingLabels) {
    const ids = LABEL_FINDINGS[label];
    if (ids === undefined) unmapped.push(label); else ids.forEach((id) => chips.add(id));
  }
  for (const id of f.recordedFindingIds ?? []) if (getChipById(id)) chips.add(id); else unmapped.push(id);
  const assessed = new Set<string>();
  for (const q of f.questionnaires) {
    const rule = QUESTIONNAIRE[q.type];
    if (!rule) { if (!NEGATIVE.test(q.outcome)) unmapped.push(`${q.type}: ${q.outcome}`); continue; }
    if (/cut ?off scores available/i.test(q.outcome)) continue; // not scoreable: not screened
    rule.assesses.forEach((id) => assessed.add(id));
    if (!NEGATIVE.test(q.outcome)) rule.positive(q.outcome).forEach((id) => chips.add(id));
  }
  // One observation per examined module, plus one per module a finding belongs to.
  const byModule = new Map<ModuleType, string[]>();
  for (const organ of f.organsExamined) for (const m of ORGAN_MODULES[organ.toUpperCase()] ?? []) if (!byModule.has(m)) byModule.set(m, []);
  if (assessed.size) byModule.set("neurodevelopment", byModule.get("neurodevelopment") ?? []);
  for (const id of chips) {
    const m = moduleOf(id);
    if (m) byModule.set(m, [...(byModule.get(m) ?? []), id]);
  }
  const observations: Observation[] = [...byModule].map(([moduleType, selectedChips]) => ({ moduleType, annotationData: { selectedChips } }));
  const report = computeFourDReport(f.child, observations, screenerName);
  // Behaviour and learning: screened only through their own questionnaire (or a finding of that kind).
  for (const cat of ["behavioral", "learning", "delay", "disability"] as const) {
    report.categories[cat] = report.categories[cat].map((r) =>
      r.condition.sourceModules.includes("neurodevelopment") && r.status === "absent" && !r.condition.chipIds.some((id) => assessed.has(id))
        ? { condition: r.condition, status: "not_screened" as const } : r);
    const list = report.categories[cat];
    report.summary[cat] = { present: list.filter((r) => r.status === "present").length, absent: list.filter((r) => r.status === "absent").length,
      notScreened: list.filter((r) => r.status === "not_screened").length };
  }
  return { ...report, unmapped, pendingSignOff: true };
}

/** The V3 module a finding id belongs to (from its prefix, checked against the finding list). */
const PREFIX_MODULE: Record<string, ModuleType> = {
  v: "vision", d: "dental", s: "skin", e: "ear", hr: "hearing", ee: "eyes_external", ga: "general_appearance", h: "hair", na: "nails",
  no: "nose", th: "throat", nk: "neck", ab: "abdomen", p: "posture", m: "motor", ly: "lymph", n: "neurodevelopment", r: "respiratory",
  vt: "vitals", imm: "immunization", ca: "cardiac", pu: "pulmonary", muac: "muac", ni: "nutrition_intake", iv: "intervention",
};
export function moduleOf(findingId: string): ModuleType | null {
  const prefix = /^[a-z]+/.exec(findingId)?.[0] ?? "";
  return getChipById(findingId) ? PREFIX_MODULE[prefix] ?? null : null;
}

/** 4D conditions that point at finding ids the finding list does not have (can never be "present"): for sign-off. */
export const UNREACHABLE_CONDITIONS = FOUR_D_CONDITIONS.filter((c) => !c.chipIds.some((id) => getChipById(id))).map((c) => c.id);
