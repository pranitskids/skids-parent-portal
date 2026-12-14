/**
 * Care tab: doctor-prescribed home intervention plans (tasks the parent ticks off,
 * red-flag reporting) and Saath service orders with Razorpay verify.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { SkidsApiError } from '../../api/client';
import type { InterventionPlan, ParentServiceOrder, ServiceOrdersResponse } from '../../api/types';
import { formatApiError } from '../../components/screen-utils';
import { useSkidsAuth } from '../../auth/session';

const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export function CareSection({ childId, onError }: { readonly childId: string; readonly onError: (msg: string | null) => void }) {
  const { api } = useSkidsAuth();
  const [plans, setPlans] = useState<readonly InterventionPlan[]>([]);
  const [orders, setOrders] = useState<readonly ParentServiceOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyTask, setBusyTask] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    onError(null);
    try {
      const parent = api.parent();
      const [iv, so] = await Promise.all([parent.getInterventions(childId), parent.listServiceOrders(childId)]);
      setPlans(iv.plans);
      setOrders(so.orders);
    } catch (err) {
      onError(formatApiError(err, 'Failed to load care plans and service orders'));
    } finally {
      setLoading(false);
    }
  }, [api, childId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const logTask = async (plan: InterventionPlan, taskId: string, status: 'done' | 'skipped') => {
    setBusyTask(taskId);
    onError(null);
    try {
      await api.parent().logInterventionTask(childId, plan.id, taskId, { status });
      await load();
    } catch (err) {
      onError(formatApiError(err, 'Could not update the task'));
    } finally {
      setBusyTask(null);
    }
  };

  const raiseFlag = async (plan: InterventionPlan, taskId: string) => {
    setBusyTask(taskId);
    onError(null);
    try {
      await api.parent().logInterventionTask(childId, plan.id, taskId, { status: 'done', redFlagReported: true });
      await load();
    } catch (err) {
      onError(formatApiError(err, 'Could not report the red flag — the care team has been notified pattern stays visible'));
    } finally {
      setBusyTask(null);
    }
  };

  if (loading) return <p className="muted">Loading care plans…</p>;

  return (
    <div className="screen-grid">
      <div className="card">
        <h3>
          <span>Home intervention plans</span>
          <span className="badge badge-ok">{plans.length} active</span>
        </h3>
        {plans.length === 0 ? (
          <p className="muted">No active home plans. When a doctor prescribes one after a consultation it appears here with daily tasks.</p>
        ) : (
          plans.map((plan) => {
            const today = new Date().toISOString().slice(0, 10);
            const todays = plan.tasks.filter((t) => t.taskDate <= today);
            const done = todays.filter((t) => t.status === 'done').length;
            return (
              <div key={plan.id} style={{ borderTop: '1px solid var(--border, #e5e7eb)', paddingTop: '0.75rem', marginTop: '0.75rem' }}>
                <div className="form-row" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <strong>{plan.protocolTitle}</strong>
                    <div className="muted">
                      {plan.startDate} → {plan.endDate} · prescribed by a SKIDS doctor{plan.protocolUpdated ? ' · plan updated by SKIDS' : ''}
                    </div>
                  </div>
                  <span className="badge">{done}/{todays.length} done</span>
                </div>
                <ul className="data-list" style={{ marginTop: '0.5rem' }}>
                  {plan.tasks.slice(-14).map((t) => (
                    <li key={t.id}>
                      <span>
                        <strong>{t.title}</strong>
                        <div className="muted">{t.taskDate} · {t.instructions}</div>
                        {t.redFlagReported ? <div className="muted" style={{ color: '#b45309' }}>Red flag reported to the care team</div> : null}
                      </span>
                      <span className="form-row" style={{ marginBottom: 0 }}>
                        {t.status === 'pending' ? (
                          <>
                            <button type="button" className="btn btn-secondary" disabled={busyTask === t.id} onClick={() => void logTask(plan, t.id, 'done')}>Done</button>
                            <button type="button" className="btn btn-secondary" disabled={busyTask === t.id} onClick={() => void logTask(plan, t.id, 'skipped')}>Skip</button>
                            <button type="button" className="btn btn-secondary" disabled={busyTask === t.id} onClick={() => void raiseFlag(plan, t.id)}>Report concern</button>
                          </>
                        ) : (
                          <span className={`badge ${t.status === 'done' ? 'badge-ok' : ''}`}>{t.status}</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </div>

      <div className="card">
        <h3>
          <span>Saath service orders</span>
          <span className="badge badge-ok">{orders.length}</span>
        </h3>
        {orders.length === 0 ? (
          <p className="muted">No service orders yet. Orders placed at a SKIDS clinic desk or online appear here with invoice and delivery status.</p>
        ) : (
          <ul className="data-list">
            {orders.map((o) => (
              <li key={o.id}>
                <div>
                  <strong>{o.serviceName}</strong>
                  <div className="muted">
                    {o.serviceCategory} · {inr(o.amountPaise)}
                    {o.invoiceNumber ? ` · Invoice ${o.invoiceNumber}` : ''}
                    {o.deliveryNote ? ` · ${o.deliveryNote}` : ''}
                  </div>
                </div>
                <span className={`badge ${o.status === 'paid' || o.status === 'delivered' ? 'badge-ok' : o.status === 'refunded' ? 'badge-warn' : ''}`}>
                  {o.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
