// The platform's data in the shape of Leap's parent app Bundle (ported from main's web/src/parent/fromPlatform.ts).
// Only doctor-signed, released data goes in; anything the platform does not have yet stays empty, and Leap's app hides
// the matching section. No clinical text is written here: finding labels are the doctor-accepted ones, referrals are
// what the doctor recorded, and organ "about"/"method" text is Leap's approved general copy (./organText).
import { referralClinicName } from '../../../api/types';
import { doctorNextSteps, organLabel } from './helpers';
import type { AtlasLibraryResponse, FamilyReportProjection, GoldVisaStatusResponse, ParentChildSummary, ParentVisaRecord, ParentVisaTier } from '../../../api/types';
import type { Bundle } from './ParentReportView';
import { ORGAN_TEXT } from './organText';

type Node = Bundle['nodes'][number];
type OrganCard = Bundle['organs'][number];

// Leap's body-figure nodes (server/src/parent-app.ts NODES): which organ lights up which point.
const NODES: ReadonlyArray<{ id: string; label: string; icon: string; side: 'L' | 'R'; organs: readonly string[] }> = [
  { id: 'eyes', label: 'Eyes', icon: 'eye', side: 'L', organs: ['EYE'] },
  { id: 'heart', label: 'Heart', icon: 'heart', side: 'L', organs: ['HEART'] },
  { id: 'lungs', label: 'Lungs', icon: 'lungs', side: 'L', organs: ['LUNGS', 'RESPIRATORY'] },
  { id: 'skin', label: 'Skin', icon: 'skin', side: 'L', organs: ['SKIN', 'HAIR'] },
  { id: 'growth', label: 'Growth', icon: 'ruler', side: 'L', organs: ['ANTHROPOMETRY'] },
  { id: 'ears', label: 'Ears', icon: 'ear', side: 'R', organs: ['EAR', 'ENT', 'HEARING'] },
  { id: 'throat', label: 'Throat', icon: 'throat', side: 'R', organs: ['THROAT'] },
  { id: 'dental', label: 'Dental', icon: 'tooth', side: 'R', organs: ['DENTAL'] },
  { id: 'blood', label: 'Blood (Hb)', icon: 'drop', side: 'R', organs: ['VITALS'] },
];
// Leap's organ keys for cards and icons
const LEAP_ORGAN: Record<string, string> = { EAR: 'ENT', HEARING: 'ENT', THROAT: 'ENT', HAIR: 'SKIN', RESPIRATORY: 'LUNGS' };
const LANE_LABEL: Record<string, string> = { physical: 'Physical', dental: 'Dental', behavioural: 'Behaviour & learning' };

export function ageYears(dob: string, now = Date.now()): number | null {
  const b = Date.parse(dob);
  if (Number.isNaN(b)) return null;
  const d = new Date(now);
  const bd = new Date(b);
  let y = d.getFullYear() - bd.getFullYear();
  if (d.getMonth() < bd.getMonth() || (d.getMonth() === bd.getMonth() && d.getDate() < bd.getDate())) y -= 1;
  return y >= 0 ? y : null;
}

export const VISA_TIER_LOOK: Record<ParentVisaTier, { type: string; name: string; colour: string }> = {
  gold: { type: 'GOLD', name: 'Gold Visa', colour: '#b8892f' },
  blue: { type: 'BLUE', name: 'Blue Visa', colour: '#1f5fa8' },
  green: { type: 'GREEN', name: 'Green Visa', colour: '#2f7d46' },
};
const TIER_ORDER: readonly ParentVisaTier[] = ['gold', 'blue', 'green'];

/** Active, unexpired cards, Gold first. An older Gold-only response (no `visas`) becomes one Gold record. */
export function activeVisaRecords(visa: GoldVisaStatusResponse | null, now = Date.now()): ParentVisaRecord[] {
  if (!visa) return [];
  const records: readonly ParentVisaRecord[] = visa.visas
    ?? (visa.goldVisaActive && visa.card
      ? [{ tier: 'gold', cardNumber: visa.card.code, status: 'active', issuedAt: visa.card.issuedAt, expiresAt: visa.card.expiresAt }]
      : []);
  return records
    .filter((v) => v.status === 'active' && (!v.expiresAt || Date.parse(v.expiresAt) > now) && v.tier in VISA_TIER_LOOK)
    .sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier));
}

// Screening organ/finding -> Atlas chapter id (mirrors SkidLeap server/src/atlas.ts chapterFor).
const ORGAN_CHAPTER: Record<string, string> = {
  DENTAL: 'mouth', ENT: 'ears', EAR: 'ears', HEARING: 'ears', THROAT: 'mouth', EYE: 'eyes',
  SKIN: 'skin', HAIR: 'skin', HEART: 'heart', LUNGS: 'lungs', RESPIRATORY: 'lungs',
  ANTHROPOMETRY: 'hormones', GROWTH: 'hormones', BEHAVIORAL: 'emotions', LEARNING: 'learning',
  VITALS: 'heart', BLOOD: 'blood',
};
const FINDING_CHAPTER: ReadonlyArray<readonly [RegExp, string]> = [
  [/haemoglobin|hemoglobin|anaemi|anemi|\bhb\b|pallor|iron/i, 'blood'],
  [/caries|cavit|plaque|gum|tooth|teeth/i, 'mouth'],
  [/underweight|overweight|obes|bmi|stunt|wast|thin/i, 'digestive'],
  [/sleep|snor/i, 'sleep'],
  [/screen/i, 'brain'],
  [/anxiety|mood|stress|behavio/i, 'emotions'],
  [/attention|adhd|learning|dyslex/i, 'learning'],
  [/speech|language/i, 'language'],
  [/wax|ear|hearing/i, 'ears'],
  [/vision|myop|squint|eye/i, 'eyes'],
];
export function chapterIdFor(organ: string, findingText: string): string | null {
  for (const [re, topic] of FINDING_CHAPTER) if (findingText && re.test(findingText)) return topic;
  return ORGAN_CHAPTER[organ.toUpperCase()] ?? null;
}

export function toBundle(
  child: ParentChildSummary,
  report: FamilyReportProjection | null,
  visa: GoldVisaStatusResponse | null,
  atlasLibrary: AtlasLibraryResponse | null = null,
): Bundle {
  const firstName = child.fullName.split(/\s+/)[0] ?? child.fullName;
  const signed = (report?.lanes ?? []).filter((l): l is Extract<typeof l, { signed: true }> => l.signed);
  const glance = (report?.atAGlance ?? []).filter((g) => g.status !== 'recheck');
  const findingsIn = (organ: string) => (report?.approvedFindings ?? []).filter((f) => f.organ === organ);
  // the doctor's referral for a lane, said once on that lane's organs that need attention
  const referral = (lane: string) => {
    const l = signed.find((x) => x.lane === lane);
    return l && l.decision === 'referred' && l.referredSpecialty ? `The doctor referred ${firstName} to ${l.referredSpecialty}.` : null;
  };

  const organs: OrganCard[] = glance.map((g) => {
    const key = LEAP_ORGAN[g.organ] ?? g.organ;
    const text = ORGAN_TEXT[key];
    const found = findingsIn(g.organ);
    const attention = g.status === 'needs_attention';
    const chapterId = chapterIdFor(key, found.map((f) => f.label).join(' '));
    const guide = chapterId ? atlasLibrary?.guides?.[chapterId] ?? null : null;
    const story = atlasLibrary?.atlas?.stories.find((s) => s.organ === key || s.organ === g.organ) ?? null;
    return {
      organSystem: key,
      title: text?.title ?? organLabel(g.organ),
      about: text?.about ?? '',
      method: text?.method ?? '',
      status: attention ? 'attention' : 'normal',
      items: found.map((f) => ({ region: organLabel(f.organ), finding: f.label, severity: f.severity })),
      detail: attention ? { title: found[0]?.label ?? g.label, body: null } : null,
      todo: attention ? referral(g.lane) : null,
      guide,
      story,
    };
  });
  const nodes: Node[] = NODES.flatMap((n) => {
    const hit = glance.filter((g) => n.organs.includes(g.organ));
    if (!hit.length) return [];
    return [{ id: n.id, label: n.label, icon: n.icon, side: n.side, status: hit.some((g) => g.status === 'needs_attention') ? 'attention' : 'healthy' }];
  });
  const approvedAt = signed.length ? Math.max(...signed.map((l) => Date.parse(l.signedAt))) : null;
  const steps = report ? doctorNextSteps(report.lanes, firstName) : [];
  const notes = signed.filter((l) => l.doctorNotes).map((l) => `${LANE_LABEL[l.lane] ?? l.lane}: ${l.doctorNotes}`);
  const cards = activeVisaRecords(visa);
  const gold = cards.find((v) => v.tier === 'gold');
  const primary = cards[0];

  return {
    child: {
      firstName,
      fullName: child.fullName,
      age: ageYears(child.dob),
      sex: child.gender,
      classGrade: report?.screening?.classGrade ?? null,
      section: report?.screening?.section ?? null,
      school: report?.screening?.school ?? null,
      regNo: child.skidsRegNo,
      regLabel: child.skidsRegNo,
    },
    approved: signed.length > 0,
    approvedAt,
    team: 'SKIDS doctors',
    helpline: report?.helpline ?? '',
    awaitingReview: (report?.lanes ?? []).filter((l) => !l.signed).map((l) => l.lane),
    validatedBy: signed.map((l) => ({ lane: l.lane, label: LANE_LABEL[l.lane] ?? l.lane, doctors: [{ name: l.signedBy.name, qualification: null }] })),
    nodes,
    counts: { healthy: nodes.filter((n) => n.status === 'healthy').length, attention: nodes.filter((n) => n.status === 'attention').length },
    organs,
    measurements: [],
    growth: null,
    summary: notes.length ? notes.join('\n') : null,
    goodNews: [],
    nextSteps: steps,
    actions: [],
    followUp: steps.length ? { needed: true, when: '', reason: steps.join(' ') } : null,
    clinic: null,
    access: {
      full: !!gold || (atlasLibrary?.access.full ?? false),
      until: gold?.expiresAt ? Date.parse(gold.expiresAt) : (atlasLibrary?.access.until ?? null),
      days: atlasLibrary?.access.days ?? 0,
    },
    nutrition: [],
    atlas: atlasLibrary?.atlas ?? null,
    visa: primary
      ? {
          code: primary.cardNumber, type: VISA_TIER_LOOK[primary.tier].type, name: VISA_TIER_LOOK[primary.tier].name, tagline: '',
          colour: VISA_TIER_LOOK[primary.tier].colour, status: 'active', valid: true,
          holder: child.fullName, school: report?.screening?.school ?? null, issuedAt: Date.parse(primary.issuedAt),
          expiresAt: primary.expiresAt ? Date.parse(primary.expiresAt) : 0, partner: referralClinicName(primary.referralClinic) ?? 'SKIDS',
          helpline: report?.helpline ?? '', note: '', offers: [], invitations: 0,
          regLabel: child.skidsRegNo,
          tiers: cards.map((v) => ({
            type: VISA_TIER_LOOK[v.tier].type, name: VISA_TIER_LOOK[v.tier].name, tagline: '', colour: VISA_TIER_LOOK[v.tier].colour,
            unlocks: { lifeRecord: v.tier === 'gold', wellnessPlan: false }, offers: [],
          })),
        }
      : null,
    privacy: null,
    packageName: report?.screening?.packageName ?? null,
    fourD: report?.nhm4d ?? null,
  };
}
