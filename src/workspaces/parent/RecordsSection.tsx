/**
 * Records tab (W2): parent-uploaded health records (presigned S3 PUT → confirm),
 * handover links for a trusted adult/doctor, the computed vaccine schedule,
 * and SKIDS nudges. All endpoints are Gold-Visa gated (402 → upgrade prompt).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SkidsApiError } from '../../api/client';
import type { CreateHandoverResponse, HealthRecord, HandoverShare, Nudge, ScheduledDose } from '../../api/types';
import { formatApiError, openFreshSignedUrl } from '../../components/screen-utils';
import { useSkidsAuth } from '../../auth/session';

const DOSE_COLOR: Record<ScheduledDose['status'], string> = { done: '#15803d', due: '#b45309', overdue: '#b91c1c', upcoming: '#64748b' };

async function sha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function RecordsSection({ childId, onError }: { readonly childId: string; readonly onError: (msg: string | null) => void }) {
  const { api } = useSkidsAuth();
  const [visaGated, setVisaGated] = useState(false);
  const [records, setRecords] = useState<readonly HealthRecord[]>([]);
  const [shares, setShares] = useState<readonly HandoverShare[]>([]);
  const [doses, setDoses] = useState<readonly ScheduledDose[]>([]);
  const [nudges, setNudges] = useState<readonly Nudge[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [newShare, setNewShare] = useState<CreateHandoverResponse | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [recordType, setRecordType] = useState<HealthRecord['record_type']>('lab_report');

  const gate = (err: unknown): boolean => {
    if (err instanceof SkidsApiError && err.isGoldVisaRequired) {
      setVisaGated(true);
      return true;
    }
    return false;
  };

  const load = useCallback(async () => {
    setLoading(true);
    onError(null);
    setVisaGated(false);
    const parent = api.parent();
    try {
      const [hr, ho, vs, nd] = await Promise.allSettled([
        parent.listHealthRecords(childId),
        parent.listHandoverShares(childId),
        parent.getVaccineSchedule(childId),
        parent.getNudges(childId),
      ]);
      if (hr.status === 'fulfilled') setRecords(hr.value.items); else if (!gate(hr.reason)) onError(formatApiError(hr.reason, 'Failed to load health records'));
      if (ho.status === 'fulfilled') setShares(ho.value.items); else if (!gate(ho.reason)) onError(formatApiError(ho.reason, 'Failed to load handover links'));
      if (vs.status === 'fulfilled') setDoses(vs.value.doses); else if (!gate(vs.reason)) onError(formatApiError(vs.reason, 'Failed to load vaccine schedule'));
      if (nd.status === 'fulfilled') setNudges(nd.value.nudges); else if (!gate(nd.reason)) onError(formatApiError(nd.reason, 'Failed to load nudges'));
    } finally {
      setLoading(false);
    }
  }, [api, childId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const upload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file || !title.trim()) {
      onError('Choose a file and give it a title first');
      return;
    }
    setUploading(true);
    onError(null);
    try {
      const sha256 = await sha256Hex(file);
      const contentType = (['application/pdf', 'image/jpeg', 'image/png'] as const).find((t) => t === file.type) ?? 'application/pdf';
      const up = await api.parent().createHealthRecordUploadUrl(childId, {
        recordType,
        title: title.trim(),
        recordDate: new Date().toISOString().slice(0, 10),
        contentType,
        sizeBytes: file.size,
        sha256,
      });
      const put = await fetch(up.uploadUrl, {
        method: 'PUT',
        headers: { 'content-type': up.headers['content-type'], 'x-amz-checksum-sha256': up.headers['x-amz-checksum-sha256'] },
        body: file,
      });
      if (!put.ok) throw new Error(`Upload failed (${put.status})`);
      await api.parent().confirmHealthRecord(childId, up.docId);
      setTitle('');
      if (fileRef.current) fileRef.current.value = '';
      await load();
    } catch (err) {
      onError(formatApiError(err, 'Health record upload failed'));
    } finally {
      setUploading(false);
    }
  };

  const createShare = async () => {
    onError(null);
    try {
      setNewShare(await api.parent().createHandoverShare(childId));
      await load();
    } catch (err) {
      onError(formatApiError(err, 'Could not create handover link'));
    }
  };

  const revokeShare = async (shareId: string) => {
    onError(null);
    try {
      await api.parent().revokeHandoverShare(childId, shareId);
      setNewShare(null);
      await load();
    } catch (err) {
      onError(formatApiError(err, 'Could not revoke the link'));
    }
  };

  if (loading) return <p className="muted">Loading records…</p>;
  if (visaGated) {
    return (
      <div className="card">
        <h3><span>Health records, handover &amp; vaccines need a Gold Visa</span><span className="badge badge-warn">GOLD_VISA_REQUIRED</span></h3>
        <p className="muted">Upload reports, create handover links, and track vaccines once the child's Gold Visa is active.</p>
      </div>
    );
  }

  return (
    <div className="screen-grid">
      <div className="card">
        <h3>
          <span>Health records</span>
          <span className="badge badge-ok">{records.length}</span>
        </h3>
        <div className="form-row">
          <select className="select" value={recordType} onChange={(e) => setRecordType(e.target.value as HealthRecord['record_type'])} aria-label="Record type">
            <option value="lab_report">Lab report</option>
            <option value="discharge_summary">Discharge summary</option>
            <option value="prescription">Prescription</option>
            <option value="imaging">Imaging</option>
            <option value="vaccination_card">Vaccination card</option>
            <option value="other">Other</option>
          </select>
          <input className="input" placeholder="Title (e.g. CBC report)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input ref={fileRef} className="input" type="file" accept="application/pdf,image/jpeg,image/png" aria-label="Record file" />
          <button type="button" className="btn" disabled={uploading} onClick={() => void upload()}>{uploading ? 'Uploading…' : 'Upload'}</button>
        </div>
        <p className="muted" style={{ fontSize: '0.85rem' }}>PDF or photo up to 10 MB. Uploaded records are private to your account and shared with doctors only through care consents.</p>
        {records.length === 0 ? <p className="muted">No health records yet.</p> : (
          <ul className="data-list">
            {records.map((r) => (
              <li key={r.id}>
                <span>
                  <strong>{r.title}</strong>
                  <div className="muted">{r.record_type} · {r.record_date}{r.provider_name ? ` · ${r.provider_name}` : ''} · {r.label}</div>
                </span>
                <button type="button" className="btn btn-secondary" onClick={() => void openFreshSignedUrl(() => api.parent().getHealthRecordUrl(childId, r.id))}>Open</button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card">
        <h3>
          <span>Handover links</span>
          <button type="button" className="btn btn-secondary" onClick={() => void createShare()}>New link</button>
        </h3>
        <p className="muted" style={{ fontSize: '0.85rem' }}>Share a time-limited link so a trusted adult or a SKIDS network doctor can view the child's care summary. The recipient verifies the child's date of birth to open it.</p>
        {newShare ? (
          <div className="info-banner">
            New link (shown once): <code>{window.location.origin}/family/handover/{newShare.token}</code>
            <div className="muted">Expires {new Date(newShare.expiresAt).toLocaleString()} · {newShare.recipientPolicy}</div>
          </div>
        ) : null}
        {shares.length === 0 ? <p className="muted">No handover links yet.</p> : (
          <ul className="data-list">
            {shares.map((s) => (
              <li key={s.id}>
                <span>
                  <strong>{s.recipient_policy}</strong>
                  <div className="muted">Created {new Date(s.created_at).toLocaleDateString()} · expires {new Date(s.expires_at).toLocaleDateString()} · {s.view_count} views{s.revoked_at ? ' · revoked' : ''}</div>
                </span>
                {!s.revoked_at ? <button type="button" className="btn btn-secondary" onClick={() => void revokeShare(s.id)}>Revoke</button> : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card">
        <h3><span>Vaccines &amp; reminders</span></h3>
        {doses.length === 0 ? <p className="muted">The vaccine schedule appears once SKIDS approves a schedule for this child's age.</p> : (
          <ul className="data-list">
            {doses.map((d) => (
              <li key={`${d.code}-${d.dose}`}>
                <span><strong>{d.label}</strong><div className="muted">Due {d.dueOn}{d.givenOn ? ` · given ${d.givenOn}` : ''}</div></span>
                <span className="badge" style={{ color: DOSE_COLOR[d.status] }}>{d.status}</span>
              </li>
            ))}
          </ul>
        )}
        {nudges.length > 0 ? (
          <div style={{ marginTop: '0.75rem' }}>
            <h4 style={{ margin: '0 0 0.35rem 0', fontSize: '0.85rem' }}>SKIDS reminders</h4>
            <ul className="data-list">
              {nudges.map((n) => (
                <li key={n.slug}><span><strong>{n.title}</strong><div className="muted">{n.message}</div></span></li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
