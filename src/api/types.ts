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

export interface FamilyReportProjection {
  readonly reportId: string;
  readonly releasedAt: string;
  readonly child: {
    readonly skidsRegNo: string;
    readonly fullName: string;
    readonly dob: string;
    readonly gender: Gender;
  };
  readonly lanes: readonly ReportLaneProjection[];
  readonly approvedFindings: readonly ApprovedFindingProjection[];
  readonly symbolicVisuals: readonly SymbolicVisualProjection[];
  readonly externalDocuments: readonly { readonly id: string; readonly title: string; readonly sizeBytes: number; readonly sharedAt: string }[];
  readonly educationalContent:
    | { readonly status: 'signed_off'; readonly reviewer: string | null; readonly signedOn: string | null }
    | { readonly status: 'pending_clinical_sign_off'; readonly notice: string };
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
