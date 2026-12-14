/**
 * Report-tab extras: doctor-signed prescriptions and infirmary visit log for the child.
 */
import React, { useCallback, useEffect, useState } from 'react';
import type { FamilyPrescriptionItem, ParentInfirmaryVisit } from '../../api/types';
import { formatApiError, openFreshSignedUrl } from '../../components/screen-utils';
import { useSkidsAuth } from '../../auth/session';

export function ReportExtras({ childId, onError }: { readonly childId: string; readonly onError: (msg: string | null) => void }) {
  const { api } = useSkidsAuth();
  const [prescriptions, setPrescriptions] = useState<readonly FamilyPrescriptionItem[]>([]);
  const [visits, setVisits] = useState<readonly ParentInfirmaryVisit[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    onError(null);
    const parent = api.parent();
    try {
      const [rx, iv] = await Promise.allSettled([parent.listPrescriptions(childId), parent.listInfirmaryVisits(childId)]);
      if (rx.status === 'fulfilled') setPrescriptions(rx.value.prescriptions);
      else onError(formatApiError(rx.reason, 'Failed to load prescriptions'));
      if (iv.status === 'fulfilled') setVisits(iv.value.visits);
      else onError(formatApiError(iv.reason, 'Failed to load infirmary visits'));
    } finally {
      setLoading(false);
    }
  }, [api, childId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <p className="muted">Loading prescriptions &amp; infirmary visits…</p>;

  return (
    <>
      <div className="card">
        <h3>
          <span>Doctor prescriptions</span>
          <span className="badge badge-ok">{prescriptions.length}</span>
        </h3>
        {prescriptions.length === 0 ? (
          <p className="muted">No prescriptions yet — signed prescriptions from consultations appear here.</p>
        ) : (
          prescriptions.map((rx) => (
            <div key={rx.id} style={{ borderTop: '1px solid var(--border, #e5e7eb)', paddingTop: '0.75rem', marginTop: '0.75rem' }}>
              <div className="form-row" style={{ justifyContent: 'space-between' }}>
                <strong>Prescription · {rx.edition}</strong>
                <button type="button" className="btn btn-secondary" onClick={() => void openFreshSignedUrl(() => api.parent().getPrescriptionPdf(childId, rx.id))}>Open PDF</button>
              </div>
              <div className="muted" style={{ fontSize: '0.85rem' }}>
                {rx.doctor.name} (Reg {rx.doctor.regNo}){rx.signedAt ? ` · signed ${new Date(rx.signedAt).toLocaleDateString()}` : ''}
              </div>
              {rx.diagnoses.length > 0 ? (
                <div className="muted" style={{ fontSize: '0.85rem' }}>Diagnosis: {rx.diagnoses.map((d) => d.label).join(', ')}</div>
              ) : null}
              {rx.medicines.length > 0 ? (
                <ul className="data-list" style={{ marginTop: '0.5rem' }}>
                  {rx.medicines.map((m, i) => (
                    <li key={i}>
                      <span>
                        <strong>{m.generic}{m.brand ? ` (${m.brand})` : ''} {m.strength} {m.form}</strong>
                        <div className="muted">{m.dose} · {m.frequency} · {m.durationDays} days</div>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {rx.tests.length > 0 ? (
                <div className="muted" style={{ fontSize: '0.85rem', marginTop: '0.35rem' }}>Tests: {rx.tests.map((t) => t.name).join(', ')}</div>
              ) : null}
              {rx.advice ? <p className="muted" style={{ fontSize: '0.85rem' }}>Advice: {rx.advice}</p> : null}
            </div>
          ))
        )}
      </div>

      <div className="card">
        <h3>
          <span>Infirmary visits</span>
          <span className="badge badge-ok">{visits.length}</span>
        </h3>
        {visits.length === 0 ? (
          <p className="muted">No infirmary visits logged for this child yet.</p>
        ) : (
          <ul className="data-list">
            {visits.map((v) => (
              <li key={v.id}>
                <span>
                  <strong>{new Date(v.at).toLocaleDateString()}</strong>{v.school ? ` · ${v.school}` : ''}
                  <div className="muted">
                    {[v.problemFaced, v.diagnosis, v.situation].filter(Boolean).join(' · ') || 'Visit logged'}
                    {v.vitals.temperatureC !== null ? ` · Temp ${v.vitals.temperatureC}°C` : ''}
                    {v.vitals.heartRateBpm !== null ? ` · HR ${v.vitals.heartRateBpm}` : ''}
                    {v.notes ? ` — ${v.notes}` : ''}
                  </div>
                </span>
                <span className="muted">{v.recordedBy ?? ''}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
