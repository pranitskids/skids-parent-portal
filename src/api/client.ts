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
  ApiErrorEnvelope,
  AuthScope,
  CreateGoldVisaOrderRequest,
  CreateGoldVisaOrderResponse,
  CreateGrowthInput,
  CreateGrowthResponse,
  DrSkidsChatRequest,
  DrSkidsChatResponse,
  FamilyPrescriptionItem,
  FamilyReportProjection,
  GoldVisaStatusResponse,
  GrowthRow,
  LifeRecordInputByKind,
  LifeRecordKind,
  ParentAppointment,
  ParentChildSummary,
  ParentConsultationClinic,
  ParentReportSummary,
  PdfLinkResponse,
  TimelineItem,
  VerifyGoldVisaRequest,
  VerifyGoldVisaResponse,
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
