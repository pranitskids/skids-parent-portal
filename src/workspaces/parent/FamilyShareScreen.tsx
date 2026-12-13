/**
 * Flow 3B Production Screen: WhatsApp Share-Link Family Report (`/r/:token`).
 *
 * Covers all 5 Family Share-Link endpoints under `/api/family/report/:token/*`:
 * - `GET /api/family/report/:token` (full family report projection: lanes, approvedFindings, symbolicVisuals, educationalContent)
 * - `GET /api/family/report/:token/pdf` (Safari-safe synchronous 15-minute PDF open)
 * - `GET /api/family/report/:token/prescriptions` (signed clinic prescriptions)
 * - `GET /api/family/report/:token/prescriptions/:rxId/pdf` (Safari-safe synchronous 15-minute Rx PDF open)
 * - `POST /api/family/report/:token/clinic-access/:accessId/revoke` (parent 1-click stop sharing with clinic, N21)
 */
import React, { useCallback, useEffect, useState } from 'react';
import type { FamilyPrescriptionItem, FamilyReportProjection } from '../../api/types';
import { useSkidsAuth } from '../../auth/session';
import { formatApiError, openFreshSignedUrl } from '../../components/screen-utils';

export function FamilyShareScreen({ token }: { readonly token: string }) {
  const { api } = useSkidsAuth();

  const [report, setReport] = useState<FamilyReportProjection | null>(null);
  const [prescriptions, setPrescriptions] = useState<readonly FamilyPrescriptionItem[]>([]);
  const [revokeAccessId, setRevokeAccessId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadShareView = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      const shareClient = api.familyReport(token);
      const [rep, rxs] = await Promise.all([shareClient.getReport(), shareClient.listPrescriptions()]);
      setReport(rep);
      setPrescriptions(rxs.prescriptions);
    } catch (err) {
      setError(formatApiError(err, 'Failed to load shared family report'));
    }
  }, [api, token]);

  useEffect(() => {
    void loadShareView();
  }, [loadShareView]);

  /** Safari-safe synchronous tab open for 15-minute presigned Report PDF link. */
  const handleOpenReportPdf = async () => {
    setError(null);
    try {
      await openFreshSignedUrl(() => api.familyReport(token).getReportPdf());
    } catch (err) {
      setError(formatApiError(err, 'Failed to open report PDF'));
    }
  };

  /** Safari-safe synchronous tab open for 15-minute presigned Rx PDF link. */
  const handleOpenRxPdf = async (rxId: string) => {
    setError(null);
    try {
      await openFreshSignedUrl(() => api.familyReport(token).getPrescriptionPdf(rxId));
    } catch (err) {
      setError(formatApiError(err, 'Failed to open prescription PDF'));
    }
  };

  const handleOpenExternalDocument = async (documentId: string) => {
    setError(null);
    try {
      await openFreshSignedUrl(() => api.familyReport(token).getExternalDocumentPdf(documentId));
    } catch (err) {
      setError(formatApiError(err, 'Failed to open shared external report'));
    }
  };

  const handleRevokeClinicAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeAccessId.trim()) return;
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.familyReport(token).revokeClinicAccess(revokeAccessId.trim());
      setStatusMsg(`Revoked clinic access grant ${res.accessId.slice(0, 8)} and recorded DPDP consent withdrawal.`);
      setRevokeAccessId('');
    } catch (err) {
      setError(formatApiError(err, 'Failed to revoke clinic access grant'));
    }
  };

  return (
    <section className="parent-surface" aria-label="Shared Family Health Report">
      <div className="form-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ margin: 0 }}>Family Health Report Share Link (/r/{token.slice(0, 12)}…)</h2>
          <p className="muted" style={{ margin: '0.2rem 0 0 0' }}>
            Requires parent OTP sign-in matching the linked parent (P9).
          </p>
        </div>
        <div className="form-row" style={{ marginBottom: 0 }}>
          <button type="button" className="btn" onClick={() => void loadShareView()}>
            Reload Report
          </button>
        </div>
      </div>

      {error ? <div className="error-banner">{error}</div> : null}
      {statusMsg ? <div className="info-banner">{statusMsg}</div> : null}

      {report ? (
        <div className="screen-grid">
          <div className="card">
            <h3>
              <span>{report.child.fullName}</span>
              <span className="badge badge-ok">{report.child.skidsRegNo}</span>
            </h3>
            <p className="muted">
              DOB: {report.child.dob} · Gender: {report.child.gender} · Released:{' '}
              {new Date(report.releasedAt).toLocaleDateString()}
            </p>
            <div className="form-row">
              <button type="button" className="btn" onClick={() => void handleOpenReportPdf()}>
                Download / Print Report PDF (15m Link)
              </button>
            </div>
            {report.externalDocuments.length > 0 ? <div style={{ marginTop: '0.75rem' }}><h4 style={{ margin: '0 0 0.35rem 0', fontSize: '0.85rem' }}>Shared external reports</h4><ul className="data-list">{report.externalDocuments.map((document) => <li key={document.id}><span>{document.title} · {(document.sizeBytes / 1024).toFixed(0)} KB</span><button type="button" className="btn btn-secondary" onClick={() => void handleOpenExternalDocument(document.id)}>Open PDF</button></li>)}</ul></div> : null}
            <ul className="data-list">
              {report.lanes.map((lane) => (
                <li key={lane.lane}>
                  <div>
                    <strong>{lane.lane}</strong>
                    {lane.signed && lane.doctorNotes ? <div className="muted">Note: {lane.doctorNotes}</div> : null}
                  </div>
                  <span className={`badge ${lane.signed ? 'badge-ok' : 'badge-warn'}`}>
                    {lane.signed ? `Signed (${lane.decision}) by ${lane.signedBy.name}` : lane.status}
                  </span>
                </li>
              ))}
            </ul>

            {report.approvedFindings.length > 0 ? (
              <div style={{ marginTop: '0.75rem' }}>
                <h4 style={{ margin: '0 0 0.35rem 0', fontSize: '0.85rem' }}>Doctor-Approved Findings</h4>
                <ul className="data-list">
                  {report.approvedFindings.map((f, idx) => (
                    <li key={idx}>
                      <span>
                        <strong>{f.label}</strong> ({f.organ})
                      </span>
                      <span className="badge badge-warn">{f.severity}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="muted" style={{ marginTop: '0.75rem' }}>
              Educational Content:{' '}
              {report.educationalContent.status === 'signed_off'
                ? `Signed off by ${report.educationalContent.reviewer}`
                : report.educationalContent.notice}
            </div>
          </div>

          <div className="card">
            <h3>
              <span>Signed Clinic Prescriptions &amp; Clinic Sharing Control</span>
              <span className="badge badge-ok">{prescriptions.length} Rx</span>
            </h3>
            {prescriptions.length === 0 ? (
              <p className="muted">No signed clinic prescriptions for this child yet.</p>
            ) : (
              <ul className="data-list">
                {prescriptions.map((rx) => (
                  <li key={rx.id}>
                    <div>
                      <strong>Dr. {rx.doctor.name}</strong> (Reg: <code>{rx.doctor.regNo}</code>)
                      {rx.advice ? <div className="muted">Advice: {rx.advice}</div> : null}
                      {rx.medicines.length > 0 ? (
                        <div className="muted">
                          Medicines: {rx.medicines.map((m) => `${m.generic} (${m.dose}, ${m.frequency})`).join('; ')}
                        </div>
                      ) : null}
                    </div>
                    <button type="button" className="btn btn-secondary" onClick={() => void handleOpenRxPdf(rx.id)}>
                      Open Rx PDF (15m Link)
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <h4 style={{ margin: '1rem 0 0.35rem 0', fontSize: '0.85rem' }}>
              Stop Sharing with a Clinic (DPDP Consent Withdrawal, N21)
            </h4>
            <form onSubmit={(e) => void handleRevokeClinicAccess(e)}>
              <div className="form-row" style={{ marginBottom: 0 }}>
                <input
                  className="input"
                  placeholder="Clinic Access Grant UUID"
                  value={revokeAccessId}
                  onChange={(e) => setRevokeAccessId(e.target.value)}
                />
                <button type="submit" className="btn btn-secondary" disabled={!revokeAccessId.trim()}>
                  Revoke Clinic Access
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}
