/**
 * Typed request & response definitions for the parent-facing API surface.
 * Extracted from `skids-aws-platform/web/src/api/types.ts` (PAR-8): only the
 * `/api/parent/*` and `/api/family/report/:token/*` contracts live here.
 * Enum values are vendored from `@skids/shared` (glossary/visa) — keep in sync.
 */
import type { IndianStateCode } from '../lib/visa';

export type { IndianStateCode };

// ---- Vendored glossary enums (mirror packages/shared/src/glossary.ts) -----------------------

export const CLINIC_EDITIONS = ['his', 'clinic_master', 'integrated'] as const;
export type ClinicEdition = (typeof CLINIC_EDITIONS)[number];

export const VALIDATION_LANES = ['physical', 'dental', 'behavioural'] as const;
export type ValidationLane = (typeof VALIDATION_LANES)[number];

export const LANE_DECISIONS = ['normal', 'review', 'referred', 'recapture'] as const;
export type LaneDecision = (typeof LANE_DECISIONS)[number];

export const GENDERS = ['M', 'F', 'O'] as const;
export type Gender = (typeof GENDERS)[number];

// ---- Auth & errors ---------------------------------------------------------------------------

export type AuthScope = 'public' | 'parent' | 'family';

export interface ApiErrorEnvelope {
  readonly error: string;
  readonly code: string;
  readonly details?: unknown;
}

export interface PdfLinkResponse {
  readonly url: string;
  readonly expiresInSeconds: number;
}

// ---- Shared report projection (family share link + parent report detail) ---------------------

export type ReportLaneProjection =
  | { readonly lane: ValidationLane; readonly status: 'Awaiting review'; readonly signed: false }
  | {
      readonly lane: ValidationLane;
      readonly status: 'Signed';
      readonly signed: true;
      readonly decision: LaneDecision;
      readonly doctorNotes: string | null;
      readonly referredSpecialty: string | null;
      readonly recaptureModules: readonly string[];
      readonly signedAt: string;
      readonly signedBy: { readonly name: string; readonly registrationNumber: string | null };
    };

export interface ApprovedFindingProjection {
  readonly lane: ValidationLane;
  readonly organ: string;
  readonly label: string;
  readonly severity: string;
}

export interface SymbolicVisualProjection {
  readonly id: string;
  readonly moduleKey: string;
  readonly organ: string;
  readonly kind: 'symbolic';
}

export interface OrganGlanceEntry {
  readonly lane: string;
  readonly organ: string;
  readonly label: string;
  readonly status: 'all_good' | 'needs_attention' | 'recheck';
}

export interface ReportScreeningMeta {
  readonly reference: string;
  readonly screenedAt: string | null;
  readonly school: string | null;
  readonly classGrade: string | null;
  readonly section: string | null;
  readonly packageName: string | null;
}

export interface FamilyReportProjection {
  readonly reportId: string;
  readonly releasedAt: string;
  readonly child: {
    readonly skidsRegNo: string;
    readonly fullName: string;
    readonly dob: string;
    readonly gender: Gender;
  };
  readonly screening: ReportScreeningMeta;
  readonly lanes: readonly ReportLaneProjection[];
  readonly atAGlance: readonly OrganGlanceEntry[];
  readonly approvedFindings: readonly ApprovedFindingProjection[];
  readonly symbolicVisuals: readonly SymbolicVisualProjection[];
  readonly externalDocuments: readonly { readonly id: string; readonly title: string; readonly sizeBytes: number; readonly sharedAt: string }[];
  readonly educationalContent:
    | { readonly status: 'signed_off'; readonly reviewer: string | null; readonly signedOn: string | null }
    | { readonly status: 'pending_clinical_sign_off'; readonly notice: string };
  /** NHM 4D summary — present only when the org contract enables it AND the 4D lists are doctor-signed-off. */
  readonly nhm4d?: import('../workspaces/parent/report/fourd').FourDReport | null;
  /** Regional SKIDS number from the school's state, e.g. "SKIDS J&K 080 6548 1542"; null when unknown. */
  readonly helpline?: string | null;
}

export interface FamilyPrescriptionItem {
  readonly id: string;
  readonly edition: ClinicEdition;
  readonly findings: readonly string[];
  readonly diagnoses: ReadonlyArray<{ readonly label: string; readonly icd?: string; readonly snomed?: string }>;
  readonly medicines: ReadonlyArray<{
    readonly generic: string;
    readonly brand?: string;
    readonly strength: string;
    readonly form: string;
    readonly dose: string;
    readonly frequency: string;
    readonly durationDays: number;
  }>;
  readonly tests: ReadonlyArray<{
    readonly name: string;
    readonly loinc?: string;
    readonly sample?: string;
  }>;
  readonly advice?: string;
  readonly attachNutrition: boolean;
  readonly attachHabits: boolean;
  readonly doctor: {
    readonly name: string;
    readonly regNo: string;
    readonly signatureUrl?: string;
  };
  readonly signedAt: string | null;
}

// ---- Parent home (/api/parent/*) ---------------------------------------------------------------

export interface ParentChildSummary {
  readonly childId: string;
  readonly fullName: string;
  readonly dob: string;
  readonly gender: Gender;
  readonly skidsRegNo: string;
  readonly goldVisa: {
    readonly active: boolean;
    readonly expiresAt: string | null;
  };
  readonly latestReport: {
    readonly reportId: string;
    readonly releasedAt: string | null;
  } | null;
}

export interface ParentReportSummary {
  readonly reportId: string;
  readonly releasedAt: string;
  readonly schoolName: string | null;
}

export interface ParentConsultationClinic {
  readonly id: string;
  readonly name: string;
  readonly city: string | null;
}

export interface ParentAppointment {
  readonly id: string;
  readonly clinic_id: string;
  readonly clinic_name?: string;
  readonly starts_at: string;
  readonly duration_minutes: number;
  readonly status: string;
  readonly note: string | null;
}

export interface GoldVisaStatusResponse {
  readonly childId: string;
  readonly goldVisaActive: boolean;
  readonly card: { readonly code: string; readonly issuedAt: string; readonly expiresAt: string } | null;
  readonly priceInrPaise: number;
  /** Every active card (Green, Blue, Gold). Older APIs send only `card`, which is Gold. */
  readonly visas?: readonly ParentVisaRecord[];
}

export type ParentVisaTier = 'green' | 'blue' | 'gold';

export interface ParentVisaRecord {
  readonly tier: ParentVisaTier;
  readonly cardNumber: string;
  readonly status: string;
  readonly issuedAt: string;
  readonly expiresAt: string | null;
  readonly referralClinic?: { readonly id: string; readonly name: string } | string | null;
  readonly helpline?: { readonly label: string; readonly number: string; readonly href: string } | null;
  readonly hisPayorCode?: string | null;
}

export interface CreateGoldVisaOrderRequest {
  readonly childId: string;
  readonly placeOfSupplyState: IndianStateCode;
}

export interface CreateGoldVisaOrderResponse {
  readonly orderId: string;
  readonly razorpayOrderId: string;
  readonly amountPaise: number;
  readonly currency: 'INR';
  readonly razorpayKeyId: string;
}

export interface VerifyGoldVisaRequest {
  readonly razorpayOrderId: string;
  readonly razorpayPaymentId: string;
  readonly razorpaySignature: string;
}

export type VerifyGoldVisaResponse =
  | { readonly status: 'active'; readonly activated: true; readonly visaCode: string; readonly invoiceNumber: string }
  | { readonly status: 'pending'; readonly activated: false };

// ---- 0–18 Life Record ---------------------------------------------------------------------------

export type LifeRecordKind =
  | 'wellness-visits'
  | 'vaccinations'
  | 'milestones'
  | 'observations'
  | 'diet'
  | 'habits';

export interface CreateWellnessVisitInput {
  readonly visitDate: string;
  readonly visitKind?: string;
  readonly providerName?: string;
  readonly notes?: string;
}

export interface CreateVaccinationInput {
  readonly vaccineCode: string;
  readonly doseNumber?: number;
  readonly administeredOn?: string;
  readonly dueOn?: string;
  readonly status: 'scheduled' | 'given' | 'missed';
  readonly notes?: string;
}

export interface CreateMilestoneInput {
  readonly domain: 'motor' | 'speech' | 'social' | 'cognitive' | 'self_care';
  readonly title: string;
  readonly expectedAgeMonths?: number;
  readonly status: 'upcoming' | 'achieved' | 'watching';
  readonly achievedOn?: string;
}

export interface CreateObservationInput {
  readonly domain: string;
  readonly summary: string;
  readonly observedOn?: string;
  readonly source?: 'manual' | 'dr_skids_confirmed';
  readonly conversationId?: string;
}

export interface CreateDietInput {
  readonly loggedOn: string;
  readonly meals: Record<string, unknown>;
}

export interface CreateHabitInput {
  readonly loggedOn: string;
  readonly habits: Record<string, unknown>;
}

export interface LifeRecordInputByKind {
  readonly 'wellness-visits': CreateWellnessVisitInput;
  readonly vaccinations: CreateVaccinationInput;
  readonly milestones: CreateMilestoneInput;
  readonly observations: CreateObservationInput;
  readonly diet: CreateDietInput;
  readonly habits: CreateHabitInput;
}

export interface CreateGrowthInput {
  readonly measuredOn: string;
  readonly heightCm?: number;
  readonly weightKg?: number;
  readonly headCircCm?: number;
}

export interface CreateGrowthResponse {
  readonly id: string;
  readonly bmi: number | null;
  readonly heightZ: number | null;
  readonly bmiZ: number | null;
}

export interface GrowthRow {
  readonly id: string;
  readonly measured_on: string;
  readonly height_cm: number | null;
  readonly weight_kg: number | null;
  readonly head_circ_cm: number | null;
  readonly bmi: number | null;
  readonly height_z: number | null;
  readonly bmi_z: number | null;
  readonly source: string;
}

export interface TimelineItem {
  readonly kind:
    | 'growth'
    | 'vaccination'
    | 'milestone'
    | 'observation'
    | 'wellness_visit'
    | 'school_report'
    | 'clinic_prescription';
  readonly id: string;
  readonly date: string;
  readonly title: string;
}

// ---- Dr. SKIDS ---------------------------------------------------------------------------------

export interface DrSkidsChatRequest {
  readonly question: string;
  readonly conversationId?: string;
}

export interface DrSkidsChatResponse {
  readonly conversationId: string;
  readonly reply: string;
  readonly grounded: boolean;
  readonly protocolRefs: ReadonlyArray<{
    readonly slug: string;
    readonly title: string;
    readonly protocolVersion: string;
    readonly distance: number;
  }>;
  readonly guardrailTriggered: boolean;
  readonly suggestedObservation: {
    readonly domain: string;
    readonly summary: string;
    readonly observedOn: string;
  } | null;
  readonly saved: false;
  readonly companionEnabled: false;
  readonly quota: { readonly used: number; readonly limit: number };
}

// ---- Infirmary visits, prescriptions, data requests (PAR-8 parity ports) -----------------------

export interface ParentInfirmaryVisit {
  readonly id: string;
  readonly school: string | null;
  readonly at: string;
  readonly situation: string | null;
  readonly problemFaced: string | null;
  readonly diagnosis: string | null;
  readonly vitals: {
    readonly temperatureC: number | null;
    readonly heartRateBpm: number | null;
    readonly bloodPressure: string | null;
    readonly spo2Percent: number | null;
    readonly heightCm: number | null;
    readonly weightKg: number | null;
  };
  readonly recordedBy: string | null;
  readonly notes: string | null;
}

export type DataRequestKind = 'copy' | 'erasure';
export type DataRequestStatus = 'requested' | 'done' | 'declined';

export interface FamilyDataRequest {
  readonly id: string;
  readonly organizationId: string;
  readonly organizationName: string;
  readonly kind: DataRequestKind;
  readonly status: DataRequestStatus;
  readonly note: string | null;
  readonly createdAt: string;
  readonly decidedAt: string | null;
}

// ---- Parent content & meal plans ---------------------------------------------------------------

export interface ParentContentResponse {
  readonly foodGuide: string | null;
  readonly visaTerms: { readonly consent: string | null; readonly refund: string | null };
}

export interface MealPlanIngredient {
  readonly name: string;
  readonly group: 'carb' | 'protein' | 'fat' | 'fibre' | 'micro';
  readonly note?: string;
}

export interface MealPlanItem {
  readonly name: string;
  readonly portionSuggestion: string;
  readonly alternatives: readonly string[];
  readonly ingredients: readonly MealPlanIngredient[];
}

export interface MealPlan {
  readonly planName: string;
  readonly description: string;
  readonly preview?: boolean;
  readonly dailyMeals?: Record<'breakfast' | 'lunch' | 'dinner' | 'snacks', readonly MealPlanItem[]>;
  readonly weeklyVarietyNotes?: string;
  readonly benefits?: string;
  readonly nuances?: string;
  readonly dayEstimate?: {
    readonly kcal: number | null;
    readonly proteinG: number | null;
    readonly carbsG: number | null;
    readonly fatG: number | null;
    readonly fibreG: number | null;
    readonly keyMicronutrients: readonly string[];
  };
}

export interface MealPlansResponse {
  readonly status: 'ok' | 'off' | 'not_approved' | 'licence_pending' | 'no_report' | 'held' | 'none_for_age';
  readonly diet?: 'veg' | 'egg' | 'nonveg' | 'jain';
  readonly plans: readonly MealPlan[];
  readonly rules: readonly string[];
  readonly libraryVersion?: string;
}

// ---- Growth tracks ------------------------------------------------------------------------------

export interface GrowthTrackTopic {
  readonly id: string;
  readonly title?: string;
  readonly body: string;
}

export interface GrowthTrackRedFlag {
  readonly id: string;
  readonly label: string;
}

export interface GrowthTrack {
  readonly slug: string;
  readonly title: string;
  readonly domain: string;
  readonly version: string;
  readonly ageMinMonths: number | null;
  readonly ageMaxMonths: number | null;
  readonly body: { readonly topics?: readonly GrowthTrackTopic[]; readonly redFlags?: readonly GrowthTrackRedFlag[] } | Record<string, unknown>;
  readonly topicsSeen: readonly string[];
  readonly redFlagsRaised: ReadonlyArray<{ readonly id: string; readonly label: string; readonly raisedOn: string }>;
}

export interface GrowthTracksResponse {
  readonly ageMonths: number;
  readonly tracks: readonly GrowthTrack[];
}

// ---- Interventions (doctor-prescribed home plans) ------------------------------------------------

export interface InterventionTask {
  readonly id: string;
  readonly planId: string;
  readonly taskDate: string;
  readonly taskKey: string;
  readonly title: string;
  readonly instructions: string;
  readonly status: 'pending' | 'done' | 'skipped';
  readonly parentNote: string | null;
  readonly redFlagReported: boolean;
  readonly loggedAt: string | null;
}

export interface InterventionPlan {
  readonly id: string;
  readonly clinicId: string;
  readonly childId: string;
  readonly protocolSlug: string;
  readonly protocolTitle: string;
  readonly protocolVersion: string;
  readonly protocolUpdated: boolean;
  readonly doctorRegNo: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly parameters: Record<string, unknown>;
  readonly status: string;
  readonly createdAt: string;
  readonly streak: { readonly current: number; readonly best: number } | Record<string, unknown>;
  readonly tasks: readonly InterventionTask[];
}

export interface InterventionsResponse {
  readonly plans: readonly InterventionPlan[];
}

export interface LogInterventionTaskInput {
  readonly status: 'done' | 'skipped';
  readonly parentNote?: string;
  readonly redFlagReported?: boolean;
}

// ---- Saath service orders -------------------------------------------------------------------------

export interface ParentServiceOrder {
  readonly id: string;
  readonly clinicId: string;
  readonly serviceId: string;
  readonly serviceCode: string;
  readonly serviceName: string;
  readonly serviceCategory: string;
  readonly deliveryMode: string;
  readonly listPricePaise: number;
  readonly discountBps: number;
  readonly amountPaise: number;
  readonly gstRateBps: number;
  readonly currency: string;
  readonly paymentChannel: string;
  readonly razorpayOrderId: string | null;
  readonly status: string;
  readonly deliveryNote: string | null;
  readonly invoiceNumber: string | null;
  readonly createdAt: string;
}

export interface ServiceOrdersResponse {
  readonly childId: string;
  readonly orders: readonly ParentServiceOrder[];
}

export interface VerifyServiceOrderResponse {
  readonly status: string;
  readonly paid?: boolean;
}

// ---- Membership tiers ------------------------------------------------------------------------------

export interface MembershipTier {
  readonly code: string;
  readonly name: string;
  readonly drSkidsDailyQuota: number;
  readonly includesLifeRecord: boolean;
  readonly includesGrowthTracks: boolean;
  readonly discountBps: number;
  readonly active: boolean;
  readonly updatedBy: string | null;
  readonly updatedAt: string;
}

// ---- Health records (W2 uploads) ---------------------------------------------------------------------

export type HealthRecordType = 'lab_report' | 'discharge_summary' | 'prescription' | 'imaging' | 'vaccination_card' | 'other';

export interface HealthRecord {
  readonly id: string;
  readonly record_type: HealthRecordType;
  readonly title: string;
  readonly record_date: string;
  readonly provider_name: string | null;
  readonly key_values_json: Record<string, string>;
  readonly content_type: string;
  readonly size_bytes: number;
  readonly confirmed_at: string | null;
  readonly label: string;
}

export interface HealthRecordUploadInput {
  readonly recordType: HealthRecordType;
  readonly title: string;
  readonly recordDate: string;
  readonly providerName?: string;
  readonly keyValues?: Record<string, string>;
  readonly contentType: 'application/pdf' | 'image/jpeg' | 'image/png';
  readonly sizeBytes: number;
  readonly sha256: string;
}

export interface HealthRecordUploadResponse {
  readonly docId: string;
  readonly uploadUrl: string;
  readonly expiresInSeconds: number;
  /** M13: S3 rejects the PUT unless both headers are sent exactly as signed. */
  readonly headers: { readonly 'content-type': string; readonly 'x-amz-checksum-sha256': string };
}

// ---- Handover links -----------------------------------------------------------------------------------

export interface HandoverShare {
  readonly id: string;
  readonly recipient_policy: string;
  readonly expires_at: string;
  readonly revoked_at: string | null;
  readonly view_count: number;
  readonly created_at: string;
}

export interface CreateHandoverResponse {
  readonly shareId: string;
  readonly token: string;
  readonly expiresAt: string;
  readonly recipientPolicy: string;
}

// ---- Vaccine schedule & nudges -------------------------------------------------------------------------

export interface ScheduledDose {
  readonly code: string;
  readonly dose: number;
  readonly label: string;
  readonly dueOn: string;
  readonly status: 'done' | 'upcoming' | 'due' | 'overdue';
  readonly givenOn: string | null;
}

export interface VaccineScheduleResponse {
  readonly schedule: ReadonlyArray<{ readonly slug: string; readonly version: string }>;
  readonly doses: readonly ScheduledDose[];
}

export interface Nudge {
  readonly slug: string;
  readonly title: string;
  readonly message: string;
  readonly rule: string;
}

export interface NudgesResponse {
  readonly nudges: readonly Nudge[];
}

/** A SKIDS education article card; `why` says which check it was picked for. */
export interface BlogCard {
  id: string;
  title: string;
  category: string | null;
  createdAt: string | null;
  thumb: string | null;
  minutes: number;
  why: string | null;
  url: string;
}

export interface BlogFeed {
  forChild: BlogCard[];
  today: BlogCard | null;
  latest: BlogCard[];
}

export interface BlogArticle extends BlogCard {
  author: string | null;
  paragraphs: string[];
}

/** SKIDS Atlas parent library (stories, practices, chapters), picked for the child's released findings. */
export interface AtlasPickItem {
  readonly id: string;
  readonly type: string;
  readonly title: string;
  readonly summary: string | null;
  readonly url: string;
  readonly imageUrl: string | null;
  readonly imageAlt: string | null;
  readonly readingMinutes: number | null;
  readonly topics: string[];
  readonly why: string;
  readonly cardUrl?: string | null;
  readonly pdfUrl?: string | null;
  readonly organ?: string;
  readonly score?: number;
}

export interface AtlasHabitItem {
  readonly letter: string;
  readonly name: string;
  readonly forChild: boolean;
  readonly pick: AtlasPickItem;
}

export interface AtlasPicksBundle {
  readonly stories: AtlasPickItem[];
  readonly practices: AtlasPickItem[];
  readonly chapters: AtlasPickItem[];
  readonly habits: AtlasHabitItem[];
  readonly libraryVersion: string | null;
}

export interface AtlasChapterGuide {
  readonly chapterId: string;
  readonly chapterTitle: string;
  readonly imageUrl: string | null;
  readonly atAge: { label: string; title: string; body: string } | null;
  readonly wonder: { n: string; u: string; f: string } | null;
  readonly nurture: Array<{ title: string; body: string }>;
  readonly watch: string[];
  readonly ask: string[];
  readonly flags: Array<{ title: string; body: string }>;
  readonly keep: string[];
}

export interface AtlasLibraryResponse {
  readonly items: ReadonlyArray<AtlasPickItem & { ageMin: number | null; ageMax: number | null }>;
  readonly age: number | null;
  readonly atlas: AtlasPicksBundle | null;
  readonly guides: Record<string, AtlasChapterGuide>;
  readonly access: { readonly full: boolean; readonly until: number | null; readonly days: number };
}

export interface AtlasItemDetailResponse extends AtlasPickItem {
  readonly pdfUrl: string | null;
  readonly reviewStatus: string | null;
  readonly ageMin: number | null;
  readonly ageMax: number | null;
  readonly content: Record<string, unknown>;
}

export interface AtlasSearchResponse {
  readonly results: AtlasPickItem[];
}

/** Blue Visa join link (/visa/<school-slug>?c=<code>) as the parent sees it. */
export type JoinLink = { active: false } | { active: true; school: string; clinic: string };
export interface JoinChild {
  firstName: string; lastName: string; dob: string; gender: 'F' | 'M' | 'O';
  reason: 'sibling' | 'staff_child' | 'not_screened'; classGrade?: string; consent: boolean;
}

/** Referral clinic name from either Visa record shape. */
export function referralClinicName(clinic: ParentVisaRecord['referralClinic']): string | null {
  if (!clinic) return null;
  return typeof clinic === 'string' ? clinic : clinic.name;
}
