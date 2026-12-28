/**
 * Flow 3A Production Screen: Parent Home (/parent), Released School Reports & PDFs (T2.1, T2.7),
 * Complete 0–18 Life Record Workspace (Timeline, Growth WHO Z-Scores, and all 6 Record Types),
 * Gold Visa GST Place-of-Supply Order & Verification, and Text-Only Dr. SKIDS Companion.
 *
 * Covers all 22 Parent App endpoints under `/api/parent/*`:
 * - Free Parent Home & Reports: `GET /children`, `GET /children/:id/reports`, `GET /children/:id/reports/:reportId`,
 *   `GET /children/:id/reports/:reportId/pdf` (Safari-safe synchronous 15-min link open)
 * - Gold Visa: `GET /children/:id/gold-visa`, `POST /gold-visa/orders`, `POST /gold-visa/verify`
 * - 0–18 Life Record (Gold-Visa-gated): `GET /children/:id/timeline`, `GET/POST /children/:id/growth`,
 *   `GET/POST /children/:id/vaccinations`, `GET/POST /children/:id/milestones`, `GET/POST /children/:id/observations`,
 *   `GET/POST /children/:id/wellness-visits`, `GET/POST /children/:id/diet`, `GET/POST /children/:id/habits`
 * - Dr. SKIDS: `POST /children/:id/dr-skids/chat` (strictly plain-text escaped rendering + explicit "Save to record" confirmation)
 */
import { referralClinicName } from '../../api/types';
import { INDIAN_STATE_CODES } from '../../lib/visa';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PARENT_CACHE_FRESHNESS, ParentSessionCache } from './parentSessionCache';
import { ParentHomeSkeleton } from './ParentSkeletons';
import { SkidsApiError } from '../../api/client';
import type {
  CreateGoldVisaOrderResponse,
  DrSkidsChatResponse,
  FamilyReportProjection,
  GoldVisaStatusResponse,
  GrowthRow,
  IndianStateCode,
  LifeRecordKind,
  ParentChildSummary,
  ParentReportSummary,
  TimelineItem,
} from '../../api/types';
import { useSkidsAuth } from '../../auth/session';
import {
  type GoldVisaPurchaseStep,
  purchaseGoldVisaWithRazorpay,
} from '../../components/razorpay-checkout';
import { devSimulatedRazorpay } from '../../components/dev-razorpay';
import { formatApiError, openFreshSignedUrl } from '../../components/screen-utils';
import { AddChild } from './AddChild';
import { CareSection } from './CareSection';
import { GrowthSection } from './GrowthSection';
import { RecordsSection } from './RecordsSection';
import { ReportExtras } from './ReportExtras';
import { LeapReportView } from './report/ParentReportView';
import { ParentReadsSection } from './report/ParentReadsSection';
import type { AtlasLibraryResponse } from '../../api/types';
import { activeVisaRecords, toBundle, VISA_TIER_LOOK } from './report/fromPlatform';
import { YourDataSection } from './YourDataSection';

type ParentSubTab = 'reports' | 'appointments' | 'liferecord' | 'care' | 'growth' | 'records' | 'goldvisa' | 'yourdata' | 'drskids';

export function ParentStarterScreen() {
  const { api, persona, signedIn } = useSkidsAuth();

  const [subTab, setSubTab] = useState<ParentSubTab>('reports');
  const [children, setChildren] = useState<readonly ParentChildSummary[]>([]);
  const [childrenLoaded, setChildrenLoaded] = useState(false);
  const [addingChild, setAddingChild] = useState(false);
  const [selectedChildId, setSelectedChildId] = useState<string>(persona.childId);
  const [reports, setReports] = useState<readonly ParentReportSummary[]>([]);
  const [selectedReport, setSelectedReport] = useState<FamilyReportProjection | null>(null);
  const [consultationClinics, setConsultationClinics] = useState<readonly { readonly id: string; readonly name: string; readonly city: string | null }[]>([]);
  const [consultations, setConsultations] = useState<readonly { readonly id: string; readonly clinic_name?: string; readonly starts_at: string; readonly duration_minutes: number; readonly status: string; readonly note: string | null }[]>([]);
  const [consultClinicId, setConsultClinicId] = useState('');
  const [consultStartsAt, setConsultStartsAt] = useState('');
  const [consultNote, setConsultNote] = useState('');

  // 0–18 Life Record state
  const [timeline, setTimeline] = useState<readonly TimelineItem[]>([]);
  const [growthRows, setGrowthRows] = useState<readonly GrowthRow[]>([]);
  const [activeRecordKind, setActiveRecordKind] = useState<LifeRecordKind>('vaccinations');
  const [recordItems, setRecordItems] = useState<ReadonlyArray<Record<string, unknown>>>([]);
  const [goldVisaRequired, setGoldVisaRequired] = useState<boolean>(false);

  // Growth entry form
  const [measuredOn, setMeasuredOn] = useState<string>('2026-11-23');
  const [heightCm, setHeightCm] = useState<string>('118.5');
  const [weightKg, setWeightKg] = useState<string>('21.4');
  const [headCircCm, setHeadCircCm] = useState<string>('');

  // Generic record entry form state across the 6 Life Record kinds
  const [vaccineCode, setVaccineCode] = useState<string>('MMR-2');
  const [vaccineDose, setVaccineDose] = useState<string>('2');
  const [vaccineStatus, setVaccineStatus] = useState<'scheduled' | 'given' | 'missed'>('given');
  const [milestoneDomain, setMilestoneDomain] = useState<'motor' | 'speech' | 'social' | 'cognitive' | 'self_care'>(
    'speech',
  );
  const [milestoneTitle, setMilestoneTitle] = useState<string>('Speaks in complete 5-word sentences');
  const [milestoneStatus, setMilestoneStatus] = useState<'upcoming' | 'achieved' | 'watching'>('achieved');
  const [obsDomain, setObsDomain] = useState<string>('vision');
  const [obsSummary, setObsSummary] = useState<string>('Squinting slightly when reading the board from the back row');
  const [visitKind, setVisitKind] = useState<string>('Annual Paediatric Check-Up');
  const [providerName, setProviderName] = useState<string>('Dr. Asha Nair');
  const [visitNotes, setVisitNotes] = useState<string>('Healthy growth trajectory; continue outdoor play 2h/day');
  const [dietMealSummary, setDietMealSummary] = useState<string>('Idli, sambar, fruit bowl, and milk');
  const [habitSleepHours, setHabitSleepHours] = useState<string>('9.5');
  const [habitOutdoorMins, setHabitOutdoorMins] = useState<string>('90');

  // Gold Visa state
  const [visaStatus, setVisaStatus] = useState<GoldVisaStatusResponse | null>(null);
  const [placeOfSupplyState, setPlaceOfSupplyState] = useState<IndianStateCode>('KA');
  const [pendingVisaOrder, setPendingVisaOrder] = useState<CreateGoldVisaOrderResponse | null>(null);
  const [visaStep, setVisaStep] = useState<GoldVisaPurchaseStep | null>(null);

  // Dr. SKIDS state
  const [question, setQuestion] = useState<string>('What milestones should I watch for at this age?');
  const [chatReply, setChatReply] = useState<DrSkidsChatResponse | null>(null);
  const [observationSaved, setObservationSaved] = useState<boolean>(false);

  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // One cache per signed-in parent. Switching child, record kind or clinic reuses it; explicit reloads (after a
  // payment, booking, upload or added child) start fresh.
  const cache = useMemo(() => new ParentSessionCache(persona.parentSub), [persona.parentSub]);

  const loadBlogFeed = useCallback(
    () => cache.getOrLoad(cache.key(selectedChildId, 'blog-feed'), PARENT_CACHE_FRESHNESS.feedMs, () => api.parent().getBlogFeed(selectedChildId)),
    [api, cache, selectedChildId],
  );
  const loadBlogArticle = useCallback(
    (id: string) => cache.getOrLoad(cache.key(null, 'blog', id), PARENT_CACHE_FRESHNESS.articleMs, () => api.parent().getBlogArticle(id)),
    [api, cache],
  );

  const [atlasLibrary, setAtlasLibrary] = useState<AtlasLibraryResponse | null>(null);
  useEffect(() => {
    setAtlasLibrary(null);
    if (persona.kind !== 'parent' || !signedIn || !selectedChildId) return;
    let active = true;
    cache.getOrLoad(cache.key(selectedChildId, 'library'), PARENT_CACHE_FRESHNESS.libraryMs, () => api.parent().getAtlasLibrary(selectedChildId))
      .then((lib) => { if (active) setAtlasLibrary(lib); }, () => { if (active) setAtlasLibrary(null); });
    return () => { active = false; };
  }, [api, cache, persona.kind, signedIn, selectedChildId]);
  const loadAtlasItem = useCallback(
    (id: string) => api.parent().getAtlasItem(selectedChildId, id),
    [api, selectedChildId],
  );

  const loadParentHome = useCallback(async (fresh = true) => {
    setError(null);
    if (fresh) cache.clear();
    try {
      const parent = api.parent();
      const F = PARENT_CACHE_FRESHNESS;
      const res = await cache.getOrLoad(cache.key(null, 'children'), F.childrenMs, () => parent.listChildren());
      setChildren(res.children);
      setChildrenLoaded(true);
      const cid = selectedChildId || res.children[0]?.childId || '';
      if (cid) {
        setSelectedChildId(cid);
        const [repRes, visaRes, clinicRes, consultationRes] = await Promise.all([
          cache.getOrLoad(cache.key(cid, 'reports'), F.feedMs, () => parent.listReports(cid)),
          cache.getOrLoad(cache.key(cid, 'visa'), F.goldVisaMs, () => parent.getGoldVisaStatus(cid)),
          cache.getOrLoad(cache.key(cid, 'clinics'), F.feedMs, () => parent.listConsultationClinics(cid)),
          cache.getOrLoad(cache.key(cid, 'consultations'), F.feedMs, () => parent.listConsultations(cid)),
        ]);
        setReports(repRes.reports);
        setVisaStatus(visaRes);
        setConsultationClinics(clinicRes.clinics);
        setConsultations(consultationRes.appointments);
        if (!consultClinicId && clinicRes.clinics[0]) setConsultClinicId(clinicRes.clinics[0].id);

        const latest = repRes.reports[0];
        if (latest) {
          const detail = await cache.getOrLoad(cache.key(cid, 'report', latest.reportId), F.articleMs,
            () => parent.getReport(cid, latest.reportId));
          setSelectedReport(detail);
        } else {
          setSelectedReport(null);
        }

        try {
          const [tlRes, grRes, recRes] = await Promise.all([
            parent.getTimeline(cid),
            parent.listGrowth(cid),
            parent.listRecords(cid, activeRecordKind),
          ]);
          setTimeline(tlRes.items);
          setGrowthRows(grRes.items);
          setRecordItems(recRes.items);
          setGoldVisaRequired(false);
        } catch (tlErr) {
          if (tlErr instanceof SkidsApiError && tlErr.isGoldVisaRequired) {
            setGoldVisaRequired(true);
            setTimeline([]);
            setGrowthRows([]);
            setRecordItems([]);
          } else {
            throw tlErr;
          }
        }
      }
    } catch (err) {
      setError(
        formatApiError(err, 'Failed to load Parent Home (switch to Parent persona in the top bar or sign in via OTP)'),
      );
    }
  }, [api, cache, selectedChildId, activeRecordKind, consultClinicId]);

  useEffect(() => {
    if (persona.kind === 'parent' && signedIn) {
      void loadParentHome(false);
    }
  }, [persona.kind, signedIn, loadParentHome]);

  /** Safari-safe synchronous tab open for 15-minute presigned Report PDF link (T2.7). */
  const handleOpenReportPdf = async (reportId: string) => {
    if (!selectedChildId) return;
    setError(null);
    try {
      await openFreshSignedUrl(() => api.parent().getReportPdf(selectedChildId, reportId));
    } catch (err) {
      setError(formatApiError(err, 'Failed to open report PDF'));
    }
  };

  const handleAddGrowth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChildId) return;
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.parent().createGrowth(selectedChildId, {
        measuredOn,
        ...(heightCm ? { heightCm: Number(heightCm) } : {}),
        ...(weightKg ? { weightKg: Number(weightKg) } : {}),
        ...(headCircCm ? { headCircCm: Number(headCircCm) } : {}),
      });
      setStatusMsg(
        `Saved growth measurement: BMI ${res.bmi ?? 'N/A'} (Height Z: ${res.heightZ ?? 'N/A'}, BMI Z: ${res.bmiZ ?? 'N/A'})`,
      );
      await loadParentHome();
    } catch (err) {
      setError(formatApiError(err, 'Failed to save growth measurement'));
    }
  };

  const handleAddLifeRecordEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChildId) return;
    setError(null);
    setStatusMsg(null);
    try {
      const parent = api.parent();
      if (activeRecordKind === 'vaccinations') {
        await parent.createRecord(selectedChildId, 'vaccinations', {
          vaccineCode: vaccineCode.trim(),
          doseNumber: Number(vaccineDose) || 1,
          administeredOn: measuredOn,
          status: vaccineStatus,
        });
      } else if (activeRecordKind === 'milestones') {
        await parent.createRecord(selectedChildId, 'milestones', {
          domain: milestoneDomain,
          title: milestoneTitle.trim(),
          status: milestoneStatus,
          achievedOn: measuredOn,
        });
      } else if (activeRecordKind === 'observations') {
        await parent.createRecord(selectedChildId, 'observations', {
          domain: obsDomain.trim(),
          summary: obsSummary.trim(),
          observedOn: measuredOn,
          source: 'manual',
        });
      } else if (activeRecordKind === 'wellness-visits') {
        await parent.createRecord(selectedChildId, 'wellness-visits', {
          visitDate: measuredOn,
          visitKind: visitKind.trim(),
          providerName: providerName.trim(),
          notes: visitNotes.trim(),
        });
      } else if (activeRecordKind === 'diet') {
        await parent.createRecord(selectedChildId, 'diet', {
          loggedOn: measuredOn,
          meals: { summary: dietMealSummary.trim() },
        });
      } else if (activeRecordKind === 'habits') {
        await parent.createRecord(selectedChildId, 'habits', {
          loggedOn: measuredOn,
          habits: {
            sleepHours: Number(habitSleepHours) || 9,
            outdoorMinutes: Number(habitOutdoorMins) || 60,
          },
        });
      }
      setStatusMsg(`Added ${activeRecordKind} entry to child Life Record.`);
      await loadParentHome();
    } catch (err) {
      setError(formatApiError(err, `Failed to save ${activeRecordKind} entry`));
    }
  };

  const handlePayGoldVisa = async (reuseExistingOrder = false, simulate = false) => {
    if (!selectedChildId || visaStep !== null) return;
    setError(null);
    setStatusMsg(null);
    const activeChild = children.find((c) => c.childId === selectedChildId);
    try {
      const parent = api.parent();
      const result = await purchaseGoldVisaWithRazorpay({
        request: {
          childId: selectedChildId,
          placeOfSupplyState,
        },
        existingOrder: reuseExistingOrder ? pendingVisaOrder : null,
        createOrder: (req) => parent.createGoldVisaOrder(req),
        verifyPayment: (req) => parent.verifyGoldVisaPayment(req),
        onStep: (step) => setVisaStep(step),
        // dev:local only: a stand-in for Razorpay's window that "pays" through the laptop server (stripped from prod)
        ...(import.meta.env.MODE === 'development' && simulate ? { loadRazorpay: devSimulatedRazorpay() } : {}),
      });

      if (result.kind === 'dismissed') {
        setPendingVisaOrder(result.order);
        setStatusMsg(
          `Payment window closed for order ${result.order.razorpayOrderId}. Click "Resume Payment" below whenever you are ready.`,
        );
        return;
      }

      if (result.verification.activated) {
        setPendingVisaOrder(null);
        setStatusMsg(
          `Gold Visa Activated! Card: ${result.verification.visaCode} · GST Invoice: ${result.verification.invoiceNumber}`,
        );
        await loadParentHome();
      } else {
        setPendingVisaOrder(result.order);
        setStatusMsg(
          'Payment received and awaiting bank capture confirmation. Your Gold Visa will activate automatically via Razorpay webhook.',
        );
      }
    } catch (err) {
      setError(formatApiError(err, 'Gold Visa payment could not be completed'));
    } finally {
      setVisaStep(null);
    }
  };

  const handleAskDrSkids = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChildId || !question.trim()) return;
    setError(null);
    setObservationSaved(false);
    try {
      const res = await api.parent().askDrSkids(selectedChildId, {
        question: question.trim(),
        conversationId: chatReply?.conversationId,
      });
      setChatReply(res);
    } catch (err) {
      setError(formatApiError(err, 'Dr. SKIDS query failed'));
    }
  };

  const handleConfirmSaveObservation = async () => {
    if (!selectedChildId || !chatReply?.suggestedObservation) return;
    setError(null);
    try {
      await api.parent().createRecord(selectedChildId, 'observations', {
        domain: chatReply.suggestedObservation.domain,
        summary: chatReply.suggestedObservation.summary,
        observedOn: chatReply.suggestedObservation.observedOn,
        source: 'dr_skids_confirmed',
        conversationId: chatReply.conversationId,
      });
      setObservationSaved(true);
      setStatusMsg('Observation saved to child Life Record.');
      await loadParentHome();
    } catch (err) {
      setError(formatApiError(err, 'Failed to save observation (Gold Visa required)'));
    }
  };

  const handleBookConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChildId || !consultClinicId || !consultStartsAt) return;
    setError(null);
    setStatusMsg(null);
    try {
      await api.parent().bookConsultation(selectedChildId, {
        clinicId: consultClinicId,
        startsAt: new Date(consultStartsAt).toISOString(),
        note: consultNote.trim() || undefined,
      });
      setStatusMsg('Consultation requested. The clinic will confirm the appointment.');
      setConsultStartsAt('');
      setConsultNote('');
      await loadParentHome();
    } catch (err) {
      setError(formatApiError(err, 'Could not request consultation'));
    }
  };

  const activeChild = children.find((c) => c.childId === selectedChildId) ?? null;

  if (persona.kind === 'parent' && signedIn && !childrenLoaded && !error) return <ParentHomeSkeleton />;

  // "Add your child": shown when no child is linked to this number yet, or when the parent asks to add another.
  if ((childrenLoaded && children.length === 0) || addingChild) {
    return (
      <section className="parent-surface" aria-label="Add your child">
        <div className="card">
          <AddChild
            onLinked={() => {
              setAddingChild(false);
              void loadParentHome();
            }}
            onCancel={children.length > 0 ? () => setAddingChild(false) : undefined}
          />
        </div>
      </section>
    );
  }

  return (
    <section className="parent-surface" aria-label="Parent Home and Life Record">
      <div className="form-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ margin: 0 }}>Flow 3 — Parent Home, School Reports, 0–18 Life Record &amp; Dr. SKIDS</h2>
          <p className="muted" style={{ margin: '0.2rem 0 0 0' }}>
            School reports are always free; the 0–18 Life Record is unlocked per child with a Gold Visa.
          </p>
        </div>
        <div className="form-row" style={{ marginBottom: 0 }}>
          <button type="button" className="btn" onClick={() => void loadParentHome()}>
            Refresh Parent Home
          </button>
        </div>
      </div>

      {children.length > 0 ? (
        <div className="form-row" style={{ marginTop: '0.65rem', alignItems: 'center' }}>
          <span className="muted">Active Child:</span>
          {children.map((ch) => (
            <button
              key={ch.childId}
              type="button"
              className={`subnav-btn ${selectedChildId === ch.childId ? 'subnav-btn-active' : ''}`}
              onClick={() => setSelectedChildId(ch.childId)}
            >
              {ch.fullName} ({ch.skidsRegNo}) · {ch.goldVisa.active ? 'Gold Visa Active' : 'Free Tier'}
            </button>
          ))}
          <button type="button" className="subnav-btn" onClick={() => setAddingChild(true)}>
            + Add child
          </button>
        </div>
      ) : null}

      <div className="subnav" role="tablist" aria-label="Parent App Sub-Views">
        <button
          type="button"
          className={`subnav-btn ${subTab === 'reports' ? 'subnav-btn-active' : ''}`}
          onClick={() => setSubTab('reports')}
        >
          1. School Reports &amp; Printable PDFs ({reports.length})
        </button>
        <button
          type="button"
          className={`subnav-btn ${subTab === 'appointments' ? 'subnav-btn-active' : ''}`}
          onClick={() => setSubTab('appointments')}
        >
          2. Book consultation ({consultations.length})
        </button>
        <button
          type="button"
          className={`subnav-btn ${subTab === 'liferecord' ? 'subnav-btn-active' : ''}`}
          onClick={() => setSubTab('liferecord')}
        >
          3. 0–18 Life Record, Growth Z-Scores &amp; Timeline
        </button>
        <button
          type="button"
          className={`subnav-btn ${subTab === 'goldvisa' ? 'subnav-btn-active' : ''}`}
          onClick={() => setSubTab('goldvisa')}
        >
          4. Gold Visa Status &amp; Upgrade ({visaStatus?.goldVisaActive ? 'Active' : 'Upgrade'})
        </button>
        <button
          type="button"
          className={`subnav-btn ${subTab === 'drskids' ? 'subnav-btn-active' : ''}`}
          onClick={() => setSubTab('drskids')}
        >
          5. Ask Dr. SKIDS (Protocol-Grounded Q&amp;A)
        </button>
        <button
          type="button"
          className={`subnav-btn ${subTab === 'care' ? 'subnav-btn-active' : ''}`}
          onClick={() => setSubTab('care')}
        >
          6. Care plans &amp; services
        </button>
        <button
          type="button"
          className={`subnav-btn ${subTab === 'growth' ? 'subnav-btn-active' : ''}`}
          onClick={() => setSubTab('growth')}
        >
          7. Growth tracks &amp; food
        </button>
        <button
          type="button"
          className={`subnav-btn ${subTab === 'records' ? 'subnav-btn-active' : ''}`}
          onClick={() => setSubTab('records')}
        >
          8. Records &amp; vaccines
        </button>
        <button
          type="button"
          className={`subnav-btn ${subTab === 'yourdata' ? 'subnav-btn-active' : ''}`}
          onClick={() => setSubTab('yourdata')}
        >
          9. Your data
        </button>
      </div>

      {error ? <div className="error-banner">{error}</div> : null}
      {statusMsg ? <div className="info-banner">{statusMsg}</div> : null}

      {subTab === 'appointments' ? (
        <div className="screen-grid">
          <div className="card">
            <h3>Book a consultation</h3>
            {consultationClinics.length === 0 ? <p className="muted">Consultation booking becomes available when this child has a linked clinic referral or screening.</p> : (
              <form onSubmit={(e) => void handleBookConsultation(e)}>
                <label className="field-label">Clinic<select className="select" value={consultClinicId} onChange={(e) => setConsultClinicId(e.target.value)}><option value="">Select clinic</option>{consultationClinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}{clinic.city ? ` · ${clinic.city}` : ''}</option>)}</select></label>
                <label className="field-label">Preferred date and time<input className="input" type="datetime-local" value={consultStartsAt} onChange={(e) => setConsultStartsAt(e.target.value)} /></label>
                <label className="field-label">Note (optional)<textarea className="input" value={consultNote} onChange={(e) => setConsultNote(e.target.value)} maxLength={300} /></label>
                <button type="submit" className="btn" disabled={!consultClinicId || !consultStartsAt}>Request consultation</button>
              </form>
            )}
          </div>
          <div className="card">
            <h3>Your consultation requests</h3>
            {consultations.length === 0 ? <p className="muted">No consultation requests yet.</p> : <ul className="data-list">{consultations.map((appointment) => <li key={appointment.id}><span><strong>{appointment.clinic_name ?? 'Clinic consultation'}</strong><div className="muted">{new Date(appointment.starts_at).toLocaleString()} · {appointment.duration_minutes} minutes</div></span><span className="badge">{appointment.status}</span></li>)}</ul>}
          </div>
        </div>
      ) : null}

      {subTab === 'reports' ? (
        <div className="screen-grid">
          <div className="card">
            <h3>
              <span>Released School Screening Reports (Free Tier)</span>
              <span className="badge badge-ok">{reports.length} reports</span>
            </h3>
            {reports.length === 0 ? (
              <p className="muted">
                No released reports yet. Sign &amp; release a screening report in Flow 1B (Doctor Cockpit).
              </p>
            ) : (
              <ul className="data-list">
                {reports.map((rep) => (
                  <li key={rep.reportId}>
                    <div>
                      <strong>{rep.schoolName ?? 'School Health Screening Report'}</strong>
                      <div className="muted">Released: {new Date(rep.releasedAt).toLocaleDateString()}</div>
                    </div>
                    <div className="form-row" style={{ marginBottom: 0 }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={async () => {
                          if (!selectedChildId) return;
                          const detail = await api.parent().getReport(selectedChildId, rep.reportId);
                          setSelectedReport(detail);
                        }}
                      >
                        View Details
                      </button>
                      <button type="button" className="btn" onClick={() => void handleOpenReportPdf(rep.reportId)}>
                        Open PDF (15m Link)
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {selectedReport && activeChild ? (
            <LeapReportView
              bundle={toBundle(activeChild, selectedReport, visaStatus, atlasLibrary)}
              loadAtlasItem={loadAtlasItem}
              onNavigate={(t) => setSubTab(t)}
            />
          ) : (
            <div className="card">
              <h3>
                <span>Health Report</span>
              </h3>
              <p className="muted">Select a report on the left to view the full doctor-signed health report.</p>
            </div>
          )}

          {selectedChildId ? <ReportExtras childId={selectedChildId} onError={setError} /> : null}

          {selectedChildId && reports.length > 0 ? (
            <ParentReadsSection
              childId={selectedChildId}
              childName={activeChild?.fullName.split(' ')[0] ?? 'your child'}
              loadFeed={loadBlogFeed}
              loadArticle={loadBlogArticle}
            />
          ) : null}
        </div>
      ) : null}

      {subTab === 'liferecord' ? (
        goldVisaRequired ? (
          <div className="card">
            <h3>
              <span>0–18 Life Record Requires an Active Gold Visa (HTTP 402)</span>
              <span className="badge badge-warn">GOLD_VISA_REQUIRED</span>
            </h3>
            <p className="muted">
              School screening reports remain free forever. Unlock the longitudinal 0–18 Life Record (Growth Z-scores,
              Vaccinations, Milestones, Observations, Wellness Visits, Diet &amp; Habits) in Tab 3.
            </p>
            <button type="button" className="btn" onClick={() => setSubTab('goldvisa')}>
              View Gold Visa Upgrade
            </button>
          </div>
        ) : (
          <div className="screen-grid">
            <div className="card">
              <h3>
                <span>Growth Tracker (WHO Z-Scores) &amp; Unified 0–18 Timeline</span>
                <span className="badge badge-ok">{timeline.length} timeline events</span>
              </h3>
              <form onSubmit={(e) => void handleAddGrowth(e)}>
                <div className="form-row">
                  <input
                    className="input"
                    type="date"
                    value={measuredOn}
                    onChange={(e) => setMeasuredOn(e.target.value)}
                    aria-label="Measurement Date"
                  />
                  <input
                    className="input"
                    type="number"
                    step="0.1"
                    placeholder="Height (cm)"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                  />
                  <input
                    className="input"
                    type="number"
                    step="0.1"
                    placeholder="Weight (kg)"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                  />
                  <input
                    className="input"
                    type="number"
                    step="0.1"
                    placeholder="Head Circ (cm, opt)"
                    value={headCircCm}
                    onChange={(e) => setHeadCircCm(e.target.value)}
                  />
                  <button type="submit" className="btn">
                    Log Growth
                  </button>
                </div>
              </form>

              {growthRows.length > 0 ? (
                <ul className="data-list" style={{ marginBottom: '0.75rem' }}>
                  {growthRows.map((g) => (
                    <li key={g.id}>
                      <span>
                        <strong>{g.measured_on}</strong>: {g.height_cm ?? '—'} cm · {g.weight_kg ?? '—'} kg
                      </span>
                      <span className="muted">
                        BMI: {g.bmi ?? '—'} (Hz: {g.height_z ?? '—'}, BMIz: {g.bmi_z ?? '—'})
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}

              <h4 style={{ margin: '0.75rem 0 0.35rem 0', fontSize: '0.85rem' }}>Unified 0–18 Timeline</h4>
              <ul className="data-list">
                {timeline.length === 0 ? (
                  <li className="muted">No timeline entries yet.</li>
                ) : (
                  timeline.map((item) => (
                    <li key={`${item.kind}-${item.id}`}>
                      <span>
                        <strong>{item.title}</strong> (<code>{item.kind}</code>)
                      </span>
                      <span className="muted">{item.date}</span>
                    </li>
                  ))
                )}
              </ul>
            </div>

            <div className="card">
              <h3>
                <span>Log &amp; Review 0–18 Life Record Entries (All 6 Types)</span>
                <span className="badge badge-ok">{recordItems.length} entries</span>
              </h3>
              <div className="form-row">
                {(
                  [
                    'vaccinations',
                    'milestones',
                    'observations',
                    'wellness-visits',
                    'diet',
                    'habits',
                  ] as const
                ).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={`subnav-btn ${activeRecordKind === k ? 'subnav-btn-active' : ''}`}
                    onClick={() => setActiveRecordKind(k)}
                  >
                    {k}
                  </button>
                ))}
              </div>

              <form onSubmit={(e) => void handleAddLifeRecordEntry(e)}>
                {activeRecordKind === 'vaccinations' ? (
                  <div className="form-row">
                    <input
                      className="input"
                      placeholder="Vaccine Code (e.g. MMR-2)"
                      value={vaccineCode}
                      onChange={(e) => setVaccineCode(e.target.value)}
                    />
                    <input
                      className="input"
                      type="number"
                      min="1"
                      max="10"
                      placeholder="Dose #"
                      value={vaccineDose}
                      onChange={(e) => setVaccineDose(e.target.value)}
                    />
                    <select
                      className="select"
                      value={vaccineStatus}
                      onChange={(e) => setVaccineStatus(e.target.value as 'scheduled' | 'given' | 'missed')}
                    >
                      <option value="given">given</option>
                      <option value="scheduled">scheduled</option>
                      <option value="missed">missed</option>
                    </select>
                  </div>
                ) : null}

                {activeRecordKind === 'milestones' ? (
                  <div className="form-row">
                    <select
                      className="select"
                      value={milestoneDomain}
                      onChange={(e) =>
                        setMilestoneDomain(
                          e.target.value as 'motor' | 'speech' | 'social' | 'cognitive' | 'self_care',
                        )
                      }
                    >
                      <option value="motor">motor</option>
                      <option value="speech">speech</option>
                      <option value="social">social</option>
                      <option value="cognitive">cognitive</option>
                      <option value="self_care">self_care</option>
                    </select>
                    <input
                      className="input"
                      placeholder="Milestone Title"
                      value={milestoneTitle}
                      onChange={(e) => setMilestoneTitle(e.target.value)}
                    />
                    <select
                      className="select"
                      value={milestoneStatus}
                      onChange={(e) => setMilestoneStatus(e.target.value as 'upcoming' | 'achieved' | 'watching')}
                    >
                      <option value="achieved">achieved</option>
                      <option value="upcoming">upcoming</option>
                      <option value="watching">watching</option>
                    </select>
                  </div>
                ) : null}

                {activeRecordKind === 'observations' ? (
                  <div className="form-row">
                    <input
                      className="input"
                      placeholder="Domain (e.g. vision, sleep)"
                      value={obsDomain}
                      onChange={(e) => setObsDomain(e.target.value)}
                    />
                    <input
                      className="input"
                      placeholder="Parent observation summary"
                      value={obsSummary}
                      onChange={(e) => setObsSummary(e.target.value)}
                    />
                  </div>
                ) : null}

                {activeRecordKind === 'wellness-visits' ? (
                  <div className="form-row">
                    <input
                      className="input"
                      placeholder="Visit Kind"
                      value={visitKind}
                      onChange={(e) => setVisitKind(e.target.value)}
                    />
                    <input
                      className="input"
                      placeholder="Provider Name"
                      value={providerName}
                      onChange={(e) => setProviderName(e.target.value)}
                    />
                    <input
                      className="input"
                      placeholder="Visit Notes"
                      value={visitNotes}
                      onChange={(e) => setVisitNotes(e.target.value)}
                    />
                  </div>
                ) : null}

                {activeRecordKind === 'diet' ? (
                  <div className="form-row">
                    <input
                      className="input"
                      placeholder="Meals summary"
                      value={dietMealSummary}
                      onChange={(e) => setDietMealSummary(e.target.value)}
                    />
                  </div>
                ) : null}

                {activeRecordKind === 'habits' ? (
                  <div className="form-row">
                    <input
                      className="input"
                      type="number"
                      step="0.5"
                      placeholder="Sleep Hours"
                      value={habitSleepHours}
                      onChange={(e) => setHabitSleepHours(e.target.value)}
                    />
                    <input
                      className="input"
                      type="number"
                      placeholder="Outdoor Minutes"
                      value={habitOutdoorMins}
                      onChange={(e) => setHabitOutdoorMins(e.target.value)}
                    />
                  </div>
                ) : null}

                <button type="submit" className="btn">
                  Save {activeRecordKind} Entry
                </button>
              </form>

              <ul className="data-list" style={{ marginTop: '0.75rem' }}>
                {recordItems.map((row, idx) => (
                  <li key={String(row.id ?? idx)}>
                    <span>
                      <strong>
                        {String(
                          row.vaccine_code ??
                            row.title ??
                            row.domain ??
                            row.visit_kind ??
                            row.logged_on ??
                            activeRecordKind,
                        )}
                      </strong>
                    </span>
                    <span className="muted">
                      {String(row.status ?? row.summary ?? row.provider_name ?? row.observed_on ?? '')}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )
      ) : null}

      {subTab === 'care' && selectedChildId ? (
        <CareSection childId={selectedChildId} onError={setError} />
      ) : null}

      {subTab === 'growth' && selectedChildId ? (
        <GrowthSection childId={selectedChildId} onError={setError} />
      ) : null}

      {subTab === 'records' && selectedChildId ? (
        <RecordsSection childId={selectedChildId} onError={setError} />
      ) : null}

      {subTab === 'yourdata' && selectedChildId ? (
        <YourDataSection childId={selectedChildId} onError={setError} />
      ) : null}

      {subTab === 'goldvisa' ? (
        <div className="card">
          <h3>
            <span>SKIDS Gold Visa Membership &amp; GST Tax Invoice Checkout</span>
            {visaStatus ? (
              <span className={`badge ${visaStatus.goldVisaActive ? 'badge-ok' : 'badge-warn'}`}>
                {visaStatus.goldVisaActive
                  ? `Active (${visaStatus.card?.code})`
                  : `₹${(visaStatus.priceInrPaise / 100).toFixed(2)}`}
              </span>
            ) : null}
          </h3>
          {activeVisaRecords(visaStatus).filter((v) => v.tier !== 'gold').map((v) => (
            <div key={v.cardNumber} className="info-banner" style={{ borderLeft: `4px solid ${VISA_TIER_LOOK[v.tier].colour}` }}>
              <strong>{VISA_TIER_LOOK[v.tier].name} active:</strong> Card <code>{v.cardNumber}</code>
              {v.expiresAt ? <> · Valid until {new Date(v.expiresAt).toLocaleDateString()}</> : null}
              {referralClinicName(v.referralClinic) ? <> · Referral hospital: {referralClinicName(v.referralClinic)}</> : null}
              {v.helpline ? <> · {v.helpline.label}: <a href={v.helpline.href}>{v.helpline.number}</a></> : null}
            </div>
          ))}
          {visaStatus?.goldVisaActive && visaStatus.card ? (
            <div className="info-banner">
              <strong>Gold Visa Active:</strong> Card <code>{visaStatus.card.code}</code> · Valid until{' '}
              {new Date(visaStatus.card.expiresAt).toLocaleDateString()}
            </div>
          ) : (
            <div>
              <p className="muted">
                Select your Indian State / UT (Place of Supply for CGST+SGST vs IGST tax invoice calculation) and pay
                securely via Razorpay Checkout (UPI, Card, Netbanking):
              </p>
              <div className="form-row">
                <select
                  className="select"
                  value={placeOfSupplyState}
                  disabled={visaStep !== null}
                  onChange={(e) => {
                    setPlaceOfSupplyState(e.target.value as IndianStateCode);
                    setPendingVisaOrder(null);
                  }}
                  aria-label="Place of Supply State"
                >
                  {INDIAN_STATE_CODES.map((st) => (
                    <option key={st} value={st}>
                      State Code: {st}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn"
                  disabled={!selectedChildId || visaStep !== null}
                  onClick={() => void handlePayGoldVisa(false)}
                >
                  {visaStep === 'creating_order'
                    ? 'Creating Order…'
                    : visaStep === 'awaiting_payment'
                      ? 'Complete Payment in Razorpay…'
                      : visaStep === 'verifying_payment'
                        ? 'Verifying Payment…'
                        : visaStatus
                          ? `Pay ₹${(visaStatus.priceInrPaise / 100).toFixed(2)} & Activate Gold Visa`
                          : 'Pay & Activate Gold Visa'}
                </button>
                {import.meta.env.MODE === 'development' ? (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={!selectedChildId || visaStep !== null}
                    onClick={() => void handlePayGoldVisa(false, true)}
                    title="dev:local only: completes a fake payment through the real verify route"
                  >
                    Simulate payment (dev:local)
                  </button>
                ) : null}
                {pendingVisaOrder && visaStep === null ? (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void handlePayGoldVisa(true)}
                  >
                    Resume Payment ({pendingVisaOrder.razorpayOrderId})
                  </button>
                ) : null}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {subTab === 'drskids' ? (
        <div className="card">
          <h3>
            <span>Dr. SKIDS — Protocol-Grounded Parent Companion (Text-Only, ADR-0004)</span>
            {chatReply ? (
              <span className="badge badge-ok">
                Daily Quota {chatReply.quota.used}/{chatReply.quota.limit}
              </span>
            ) : null}
          </h3>
          <form onSubmit={(e) => void handleAskDrSkids(e)}>
            <div className="form-row">
              <input
                className="input"
                placeholder="Ask a text question about your child's health or milestones…"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
              <button type="submit" className="btn" disabled={!selectedChildId || !question.trim()}>
                Ask Dr. SKIDS
              </button>
            </div>
          </form>

          {chatReply ? (
            <div className="info-banner" style={{ background: '#f8fafc', color: '#0f172a', borderColor: '#cbd5e1' }}>
              <div className="muted" style={{ marginBottom: '0.25rem' }}>
                Grounded in SKIDS Atlas: <code>{String(chatReply.grounded)}</code> · Protocols:{' '}
                {chatReply.protocolRefs.map((p) => `${p.title} (${p.protocolVersion})`).join(', ') || 'None'}
              </div>
              {/* Strictly plain-text escaped rendering (Review W-1/W-2 note) */}
              <p style={{ margin: '0.4rem 0' }}>{chatReply.reply}</p>

              {chatReply.suggestedObservation && !observationSaved ? (
                <div style={{ marginTop: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void handleConfirmSaveObservation()}
                  >
                    Save Suggested Observation to Life Record ({chatReply.suggestedObservation.domain})
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
