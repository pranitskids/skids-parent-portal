/**
 * Typed HTTP client for the SKIDS platform API — parent-facing surface only.
 * Extracted from `skids-aws-platform/web/src/api/client.ts` (PAR-8):
 * `/api/family/report/:token/*` (share links) and `/api/parent/*` (OTP parent app).
 *
 * Security:
 * - Auth headers come from `getAuthHeaders(scope)` supplied by `AuthProvider`:
 *   `Authorization: Bearer <cognitoIdToken>` in production, or the laptop-only
 *   `x-test-parent-otp-sub` header in dev:local (`import.meta.env.DEV` only).
 */
import type {
  AtlasItemDetailResponse,
  AtlasLibraryResponse,
  AtlasSearchResponse,
  BlogArticle,
  BlogFeed,
  ApiErrorEnvelope,
  AuthScope,
  CreateGoldVisaOrderRequest,
  CreateGoldVisaOrderResponse,
  CreateGrowthInput,
  CreateGrowthResponse,
  CreateHandoverResponse,
  DataRequestKind,
  DrSkidsChatRequest,
  DrSkidsChatResponse,
  FamilyDataRequest,
  FamilyPrescriptionItem,
  FamilyReportProjection,
  GoldVisaStatusResponse,
  GrowthRow,
  GrowthTracksResponse,
  HealthRecord,
  HealthRecordUploadInput,
  HealthRecordUploadResponse,
  InterventionPlan,
  InterventionsResponse,
  LifeRecordInputByKind,
  LifeRecordKind,
  LogInterventionTaskInput,
  MealPlansResponse,
  MembershipTier,
  NudgesResponse,
  ParentAppointment,
  ParentChildSummary,
  ParentConsultationClinic,
  ParentContentResponse,
  ParentInfirmaryVisit,
  ParentReportSummary,
  PdfLinkResponse,
  ServiceOrdersResponse,
  TimelineItem,
  VaccineScheduleResponse,
  VerifyGoldVisaRequest,
  VerifyGoldVisaResponse,
  VerifyServiceOrderResponse,
  HandoverShare,
} from './types';

export class SkidsApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
    public readonly requestId: string | null = null,
  ) {
    super(message);
    this.name = 'SkidsApiError';
  }

  get isOtpRequired(): boolean {
    return this.status === 401 && this.code === 'OTP_REQUIRED';
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  get isGoldVisaRequired(): boolean {
    return this.status === 402 && this.code === 'GOLD_VISA_REQUIRED';
  }

  get isValidationError(): boolean {
    return this.status === 400 && this.code === 'VALIDATION_ERROR';
  }

  get isChildMerged(): boolean {
    return this.status === 409 && this.code === 'CHILD_MERGED';
  }
}

export interface SkidsApiClientOptions {
  /** Base origin (default `''` for same-origin hosting or the Vite dev proxy). */
  readonly baseUrl?: string;
  /** Custom fetch implementation for unit tests. */
  readonly fetchImpl?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  /** Supplies auth headers for the given route scope (`parent`, `family`, `public`). */
  readonly getAuthHeaders?: (scope: AuthScope) => Promise<Record<string, string>> | Record<string, string>;
}

export function createSkidsApiClient(options: SkidsApiClientOptions = {}) {
  const baseUrl = (options.baseUrl ?? '').replace(/\/+$/, '');
  const fetchFn = options.fetchImpl ?? globalThis.fetch.bind(globalThis);

  async function request<T>(
    scope: AuthScope,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
  ): Promise<T> {
    const authHeaders = (await options.getAuthHeaders?.(scope)) ?? {};
    const headers: Record<string, string> = {
      accept: 'application/json',
      ...authHeaders,
    };
    if (body !== undefined) {
      headers['content-type'] = 'application/json';
    }

    const res = await fetchFn(`${baseUrl}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    const requestId = res.headers.get('x-request-id');
    const text = await res.text();
    let parsed: unknown = null;
    if (text.length > 0) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const env = (parsed && typeof parsed === 'object' ? parsed : {}) as Partial<ApiErrorEnvelope>;
      throw new SkidsApiError(
        res.status,
        typeof env.code === 'string' ? env.code : `HTTP_${res.status}`,
        typeof env.error === 'string' ? env.error : `Request failed with status ${res.status}`,
        env.details,
        requestId,
      );
    }

    return parsed as T;
  }

  const client = {
    /** Flow 3A: Family share-link endpoints (`/api/family/report/:token/*`). */
    familyReport(token: string) {
      const prefix = `/api/family/report/${encodeURIComponent(token)}`;
      return {
        getReport(): Promise<FamilyReportProjection> {
          return request('family', 'GET', prefix);
        },
        getReportPdf(): Promise<PdfLinkResponse> {
          return request('family', 'GET', `${prefix}/pdf`);
        },
        getExternalDocumentPdf(documentId: string): Promise<PdfLinkResponse> {
          return request('family', 'GET', `${prefix}/external-documents/${encodeURIComponent(documentId)}/pdf`);
        },
        listPrescriptions(): Promise<{ prescriptions: readonly FamilyPrescriptionItem[] }> {
          return request('family', 'GET', `${prefix}/prescriptions`);
        },
        getPrescriptionPdf(rxId: string): Promise<PdfLinkResponse> {
          return request('family', 'GET', `${prefix}/prescriptions/${encodeURIComponent(rxId)}/pdf`);
        },
        revokeClinicAccess(accessId: string): Promise<{ ok: true; revoked: true; accessId: string }> {
          return request('family', 'POST', `${prefix}/clinic-access/${encodeURIComponent(accessId)}/revoke`);
        },
      };
    },

    /** Flow 3B: OTP-authenticated Parent App endpoints (`/api/parent/*`). */
    parent() {
      const prefix = '/api/parent';
      return {
        listChildren(): Promise<{ children: readonly ParentChildSummary[] }> {
          return request('parent', 'GET', `${prefix}/children`);
        },
        getBlogFeed(childId: string): Promise<BlogFeed> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/feed`);
        },
        getBlogArticle(id: string): Promise<BlogArticle> {
          return request('parent', 'GET', `${prefix}/blogs/${encodeURIComponent(id)}`);
        },
        getAtlasLibrary(childId: string): Promise<AtlasLibraryResponse> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/library`);
        },
        getAtlasItem(childId: string, itemId: string): Promise<AtlasItemDetailResponse> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/atlas/${encodeURIComponent(itemId)}`);
        },
        searchAtlasLibrary(childId: string, q: string): Promise<AtlasSearchResponse> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/search?q=${encodeURIComponent(q)}`);
        },
        joinLink(code: string): Promise<import('./types').JoinLink> {
          return request('parent', 'GET', `${prefix}/join/${encodeURIComponent(code)}`);
        },
        joinVisa(code: string, body: import('./types').JoinChild): Promise<{ childId: string }> {
          return request('parent', 'POST', `${prefix}/join/${encodeURIComponent(code)}/children`, body);
        },
        listAddChildSchools(): Promise<{ schools: readonly { id: string; name: string; city: string | null }[] }> {
          return request('parent', 'GET', `${prefix}/add-child/schools`);
        },
        /** Link a child by school + admission number + DOB; wrong details count against the signed-in number. */
        addChild(body: { schoolId: string; admissionNo: string; dob: string }): Promise<{ status: 'linked' | 'queued' | 'blocked' }> {
          return request('parent', 'POST', `${prefix}/add-child`, body);
        },
        addChildByQr(body: { code: string; dob: string } | { legacyStudentId: string; legacyScreeningId: string; dob: string }): Promise<{ status: 'linked' | 'queued' | 'blocked' }> {
          return request('parent', 'POST', `${prefix}/add-child/qr`, body);
        },
        listReports(childId: string): Promise<{ reports: readonly ParentReportSummary[] }> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/reports`);
        },
        getReport(childId: string, reportId: string): Promise<FamilyReportProjection> {
          return request(
            'parent',
            'GET',
            `${prefix}/children/${encodeURIComponent(childId)}/reports/${encodeURIComponent(reportId)}`,
          );
        },
        getReportPdf(childId: string, reportId: string): Promise<PdfLinkResponse> {
          return request(
            'parent',
            'GET',
            `${prefix}/children/${encodeURIComponent(childId)}/reports/${encodeURIComponent(reportId)}/pdf`,
          );
        },
        getGoldVisaStatus(childId: string): Promise<GoldVisaStatusResponse> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/gold-visa`);
        },
        createGoldVisaOrder(input: CreateGoldVisaOrderRequest): Promise<CreateGoldVisaOrderResponse> {
          return request('parent', 'POST', `${prefix}/gold-visa/orders`, input);
        },
        verifyGoldVisaPayment(input: VerifyGoldVisaRequest): Promise<VerifyGoldVisaResponse> {
          return request('parent', 'POST', `${prefix}/gold-visa/verify`, input);
        },
        createRecord<K extends LifeRecordKind>(
          childId: string,
          kind: K,
          input: LifeRecordInputByKind[K],
        ): Promise<{ id: string; kind: K }> {
          return request(
            'parent',
            'POST',
            `${prefix}/children/${encodeURIComponent(childId)}/${encodeURIComponent(kind)}`,
            input,
          );
        },
        listRecords<K extends LifeRecordKind>(
          childId: string,
          kind: K,
        ): Promise<{ kind: K; items: ReadonlyArray<Record<string, unknown>> }> {
          return request(
            'parent',
            'GET',
            `${prefix}/children/${encodeURIComponent(childId)}/${encodeURIComponent(kind)}`,
          );
        },
        createGrowth(childId: string, input: CreateGrowthInput): Promise<CreateGrowthResponse> {
          return request('parent', 'POST', `${prefix}/children/${encodeURIComponent(childId)}/growth`, input);
        },
        listGrowth(childId: string): Promise<{ items: readonly GrowthRow[] }> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/growth`);
        },
        getTimeline(childId: string): Promise<{ childId: string; items: readonly TimelineItem[] }> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/timeline`);
        },
        listConsultationClinics(childId: string): Promise<{ readonly childId: string; readonly clinics: readonly ParentConsultationClinic[] }> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/consultation-clinics`);
        },
        listConsultations(childId: string): Promise<{ readonly childId: string; readonly appointments: readonly ParentAppointment[] }> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/consultations`);
        },
        bookConsultation(childId: string, input: { readonly clinicId: string; readonly startsAt: string; readonly durationMinutes?: number; readonly note?: string }): Promise<{ readonly appointment: ParentAppointment }> {
          return request('parent', 'POST', `${prefix}/children/${encodeURIComponent(childId)}/consultations`, input);
        },
        askDrSkids(childId: string, input: DrSkidsChatRequest): Promise<DrSkidsChatResponse> {
          return request('parent', 'POST', `${prefix}/children/${encodeURIComponent(childId)}/dr-skids/chat`, input);
        },
        // ---- PAR-8 parity surface (ported APIs) ----
        listInfirmaryVisits(childId: string): Promise<{ visits: readonly ParentInfirmaryVisit[] }> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/infirmary-visits`);
        },
        listPrescriptions(childId: string): Promise<{ prescriptions: readonly FamilyPrescriptionItem[] }> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/prescriptions`);
        },
        getPrescriptionPdf(childId: string, rxId: string): Promise<PdfLinkResponse> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/prescriptions/${encodeURIComponent(rxId)}/pdf`);
        },
        listDataRequests(childId: string): Promise<{ requests: readonly FamilyDataRequest[] }> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/data-requests`);
        },
        createDataRequest(childId: string, input: { kind: DataRequestKind; note?: string }): Promise<{ requests: ReadonlyArray<FamilyDataRequest> }> {
          return request('parent', 'POST', `${prefix}/children/${encodeURIComponent(childId)}/data-requests`, input);
        },
        getContent(childId: string): Promise<ParentContentResponse> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/content`);
        },
        getMealPlans(childId: string, diet: 'veg' | 'egg' | 'nonveg' | 'jain' = 'veg'): Promise<MealPlansResponse> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/meal-plans?diet=${diet}`);
        },
        getGrowthTracks(childId: string): Promise<GrowthTracksResponse> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/growth-tracks`);
        },
        markGrowthTopicSeen(childId: string, slug: string, topicId: string): Promise<{ ok: true }> {
          return request('parent', 'POST', `${prefix}/children/${encodeURIComponent(childId)}/growth-tracks/${encodeURIComponent(slug)}/topics/${encodeURIComponent(topicId)}/seen`, {});
        },
        raiseGrowthRedFlag(childId: string, slug: string, flagId: string): Promise<{ ok: true }> {
          return request('parent', 'POST', `${prefix}/children/${encodeURIComponent(childId)}/growth-tracks/${encodeURIComponent(slug)}/red-flags/${encodeURIComponent(flagId)}`, {});
        },
        getInterventions(childId: string): Promise<InterventionsResponse> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/interventions`);
        },
        logInterventionTask(childId: string, planId: string, taskId: string, input: LogInterventionTaskInput): Promise<InterventionPlan> {
          return request('parent', 'POST', `${prefix}/children/${encodeURIComponent(childId)}/interventions/${encodeURIComponent(planId)}/tasks/${encodeURIComponent(taskId)}`, input);
        },
        listServiceOrders(childId: string): Promise<ServiceOrdersResponse> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/service-orders`);
        },
        verifyServiceOrderPayment(orderId: string, input: { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string }): Promise<VerifyServiceOrderResponse> {
          return request('parent', 'POST', `${prefix}/service-orders/${encodeURIComponent(orderId)}/verify`, input);
        },
        listMembershipTiers(): Promise<{ tiers: readonly MembershipTier[] }> {
          return request('parent', 'GET', `${prefix}/membership-tiers`);
        },
        listHealthRecords(childId: string): Promise<{ items: readonly HealthRecord[] }> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/health-records`);
        },
        createHealthRecordUploadUrl(childId: string, input: HealthRecordUploadInput): Promise<HealthRecordUploadResponse> {
          return request('parent', 'POST', `${prefix}/children/${encodeURIComponent(childId)}/health-records/upload-url`, input);
        },
        confirmHealthRecord(childId: string, docId: string): Promise<{ docId: string; status: string; label: string }> {
          return request('parent', 'POST', `${prefix}/children/${encodeURIComponent(childId)}/health-records/${encodeURIComponent(docId)}/confirm`);
        },
        getHealthRecordUrl(childId: string, docId: string): Promise<PdfLinkResponse> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/health-records/${encodeURIComponent(docId)}/url`);
        },
        deleteHealthRecord(childId: string, docId: string): Promise<void> {
          return request('parent', 'DELETE', `${prefix}/children/${encodeURIComponent(childId)}/health-records/${encodeURIComponent(docId)}`);
        },
        listHandoverShares(childId: string): Promise<{ items: readonly HandoverShare[] }> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/handover`);
        },
        createHandoverShare(childId: string): Promise<CreateHandoverResponse> {
          return request('parent', 'POST', `${prefix}/children/${encodeURIComponent(childId)}/handover`, {});
        },
        revokeHandoverShare(childId: string, shareId: string): Promise<void> {
          return request('parent', 'DELETE', `${prefix}/children/${encodeURIComponent(childId)}/handover/${encodeURIComponent(shareId)}`);
        },
        getVaccineSchedule(childId: string): Promise<VaccineScheduleResponse> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/vaccine-schedule`);
        },
        getNudges(childId: string): Promise<NudgesResponse> {
          return request('parent', 'GET', `${prefix}/children/${encodeURIComponent(childId)}/nudges`);
        },
      };
    },
  };

  return {
    ...client,
    domains: {
      parent: client.parent,
      family: client.familyReport,
    },
  };
}

export type SkidsApiClient = ReturnType<typeof createSkidsApiClient>;
