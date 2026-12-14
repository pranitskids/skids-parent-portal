/**
 * Your Data tab (DPDP): request a portable copy of the child's data or ask for
 * erasure, and see each organization's request status.
 */
import React, { useCallback, useEffect, useState } from 'react';
import type { FamilyDataRequest } from '../../api/types';
import { formatApiError } from '../../components/screen-utils';
import { useSkidsAuth } from '../../auth/session';

export function YourDataSection({ childId, onError }: { readonly childId: string; readonly onError: (msg: string | null) => void }) {
  const { api } = useSkidsAuth();
  const [requests, setRequests] = useState<readonly FamilyDataRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const [busyKind, setBusyKind] = useState<'copy' | 'erasure' | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    onError(null);
    try {
      setRequests((await api.parent().listDataRequests(childId)).requests);
    } catch (err) {
      onError(formatApiError(err, 'Failed to load data requests'));
    } finally {
      setLoading(false);
    }
  }, [api, childId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (kind: 'copy' | 'erasure') => {
    setBusyKind(kind);
    onError(null);
    try {
      await api.parent().createDataRequest(childId, { kind, note: note.trim() || undefined });
      setNote('');
      await load();
    } catch (err) {
      onError(formatApiError(err, kind === 'copy' ? 'Could not request a data copy' : 'Could not request erasure'));
    } finally {
      setBusyKind(null);
    }
  };

  if (loading) return <p className="muted">Loading data requests…</p>;

  return (
    <div className="screen-grid">
      <div className="card">
        <h3><span>Your data rights (DPDP)</span></h3>
        <p className="muted">
          Under India's Digital Personal Data Protection Act you can ask SKIDS for a copy of your child's data or
          request erasure. Requests go to the responsible organization and are actioned by SKIDS's privacy officer.
        </p>
        <div className="form-row">
          <input className="input" placeholder="Note for the privacy officer (optional)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Request note" />
        </div>
        <div className="form-row">
          <button type="button" className="btn" disabled={busyKind !== null} onClick={() => void submit('copy')}>
            {busyKind === 'copy' ? 'Requesting…' : 'Request a copy of my data'}
          </button>
          <button type="button" className="btn btn-secondary" disabled={busyKind !== null} onClick={() => void submit('erasure')}>
            {busyKind === 'erasure' ? 'Requesting…' : 'Request erasure'}
          </button>
        </div>
      </div>
      <div className="card">
        <h3>
          <span>Request history</span>
          <span className="badge badge-ok">{requests.length}</span>
        </h3>
        {requests.length === 0 ? <p className="muted">No data requests yet.</p> : (
          <ul className="data-list">
            {requests.map((r) => (
              <li key={r.id}>
                <span>
                  <strong>{r.organizationName}</strong> — {r.kind === 'copy' ? 'Data copy' : 'Erasure'}
                  <div className="muted">
                    Requested {new Date(r.createdAt).toLocaleString()}
                    {r.note ? ` · ${r.note}` : ''}
                    {r.decidedAt ? ` · decided ${new Date(r.decidedAt).toLocaleDateString()}` : ''}
                  </div>
                </span>
                <span className={`badge ${r.status === 'done' ? 'badge-ok' : r.status === 'declined' ? 'badge-warn' : ''}`}>{r.status}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
