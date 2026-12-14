/**
 * Growth & Food tab: doctor-approved SKIDS growth tracks for the child's age
 * (topics to read, red flags to raise) plus rule-based meal plans and the
 * admin-set food guide for the child's age band.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { SkidsApiError } from '../../api/client';
import type { GrowthTrack, GrowthTrackTopic, MealPlan, MealPlansResponse, ParentContentResponse } from '../../api/types';
import { formatApiError } from '../../components/screen-utils';
import { useSkidsAuth } from '../../auth/session';

type Diet = 'veg' | 'egg' | 'nonveg' | 'jain';
const DIETS: ReadonlyArray<[Diet, string]> = [['veg', 'Vegetarian'], ['egg', 'Eggetarian'], ['nonveg', 'Non-vegetarian'], ['jain', 'Jain']];
const SLOTS = ['breakfast', 'lunch', 'dinner', 'snacks'] as const;

function topicsOf(track: GrowthTrack): readonly GrowthTrackTopic[] {
  const body = track.body as { topics?: readonly GrowthTrackTopic[] };
  return body.topics ?? [];
}

function flagsOf(track: GrowthTrack) {
  const body = track.body as { redFlags?: ReadonlyArray<{ id: string; label: string }> };
  return body.redFlags ?? [];
}

const GROUP_COLOR: Record<string, string> = { carb: '#b45309', protein: '#1d4ed8', fat: '#7c3aed', fibre: '#15803d', micro: '#be185d' };

export function GrowthSection({ childId, onError }: { readonly childId: string; readonly onError: (msg: string | null) => void }) {
  const { api } = useSkidsAuth();
  const [tracks, setTracks] = useState<readonly GrowthTrack[]>([]);
  const [ageMonths, setAgeMonths] = useState<number | null>(null);
  const [content, setContent] = useState<ParentContentResponse | null>(null);
  const [diet, setDiet] = useState<Diet>('veg');
  const [meals, setMeals] = useState<MealPlansResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    onError(null);
    const parent = api.parent();
    try {
      const [gt, ct] = await Promise.allSettled([parent.getGrowthTracks(childId), parent.getContent(childId)]);
      if (gt.status === 'fulfilled') {
        setTracks(gt.value.tracks);
        setAgeMonths(gt.value.ageMonths);
      } else if (gt.reason instanceof SkidsApiError && gt.reason.isGoldVisaRequired) {
        setTracks([]);
      } else {
        onError(formatApiError(gt.reason, 'Failed to load growth tracks'));
      }
      if (ct.status === 'fulfilled') setContent(ct.value);
    } finally {
      setLoading(false);
    }
  }, [api, childId, onError]);

  const loadMeals = useCallback(async (d: Diet) => {
    try {
      setMeals(await api.parent().getMealPlans(childId, d));
    } catch (err) {
      onError(formatApiError(err, 'Failed to load meal plans'));
      setMeals(null);
    }
  }, [api, childId, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadMeals(diet);
  }, [diet, loadMeals]);

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    onError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      onError(formatApiError(err, 'Could not save'));
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <p className="muted">Loading growth tracks…</p>;

  return (
    <div className="screen-grid">
      <div className="card">
        <h3>
          <span>Growth &amp; practice tracks{ageMonths !== null ? ` (age ${Math.floor(ageMonths / 12)}y ${ageMonths % 12}m)` : ''}</span>
          <span className="badge badge-ok">{tracks.length} tracks</span>
        </h3>
        {tracks.length === 0 ? (
          <p className="muted">No growth tracks for this age yet — SKIDS publishes doctor-approved tracks per age band.</p>
        ) : (
          tracks.map((track) => (
            <div key={track.slug} style={{ borderTop: '1px solid var(--border, #e5e7eb)', paddingTop: '0.75rem', marginTop: '0.75rem' }}>
              <strong>{track.title}</strong>
              <div className="muted">{track.domain} · v{track.version}</div>
              <ul className="data-list" style={{ marginTop: '0.5rem' }}>
                {topicsOf(track).map((t) => {
                  const seen = track.topicsSeen.includes(t.id);
                  return (
                    <li key={t.id}>
                      <span>
                        <strong>{t.title ?? t.id}</strong>
                        <div className="muted">{t.body}</div>
                      </span>
                      {seen ? <span className="badge badge-ok">Read</span> : (
                        <button type="button" className="btn btn-secondary" disabled={busy === t.id} onClick={() => void act(t.id, () => api.parent().markGrowthTopicSeen(childId, track.slug, t.id))}>Mark read</button>
                      )}
                    </li>
                  );
                })}
              </ul>
              {flagsOf(track).length > 0 ? (
                <div style={{ marginTop: '0.5rem' }}>
                  <div className="muted" style={{ fontSize: '0.85rem' }}>See a doctor if you notice:</div>
                  <div className="form-row" style={{ flexWrap: 'wrap' }}>
                    {flagsOf(track).map((f) => {
                      const raised = track.redFlagsRaised.some((r) => r.id === f.id);
                      return raised ? (
                        <span key={f.id} className="badge badge-warn">{f.label} — shared with the care team</span>
                      ) : (
                        <button key={f.id} type="button" className="btn btn-secondary" disabled={busy === f.id} onClick={() => void act(f.id, () => api.parent().raiseGrowthRedFlag(childId, track.slug, f.id))}>{f.label}</button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>

      <div className="card">
        <h3>
          <span>Food plan for your child</span>
          <span className="form-row" style={{ marginBottom: 0 }}>
            {DIETS.map(([d, label]) => (
              <button key={d} type="button" className={`subnav-btn ${diet === d ? 'subnav-btn-active' : ''}`} onClick={() => setDiet(d)}>{label}</button>
            ))}
          </span>
        </h3>
        {meals === null ? <p className="muted">Loading meal plans…</p> : null}
        {meals && meals.status !== 'ok' ? (
          <p className="muted">
            {meals.status === 'no_report' ? 'Meal plans unlock once the latest screening report is released.' :
             meals.status === 'held' ? 'Meal plans are paused by the care team for this screening.' :
             meals.status === 'licence_pending' ? 'The meal library is awaiting content approval.' :
             'Meal plans are not available for this child right now.'}
          </p>
        ) : null}
        {meals?.plans.map((plan: MealPlan) => (
          <div key={plan.planName} style={{ borderTop: '1px solid var(--border, #e5e7eb)', paddingTop: '0.75rem', marginTop: '0.75rem' }}>
            <strong>{plan.planName}</strong>
            <div className="muted">{plan.description}</div>
            {plan.dayEstimate ? (
              <div className="muted" style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>
                ~{plan.dayEstimate.kcal ?? '—'} kcal · protein {plan.dayEstimate.proteinG ?? '—'}g · fibre {plan.dayEstimate.fibreG ?? '—'}g
                {plan.dayEstimate.keyMicronutrients?.length ? ` · focus: ${plan.dayEstimate.keyMicronutrients.join(', ')}` : ''}
              </div>
            ) : null}
            {SLOTS.map((slot) => {
              const items = plan.dailyMeals?.[slot];
              if (!items?.length) return null;
              return (
                <div key={slot} style={{ marginTop: '0.5rem' }}>
                  <div className="muted" style={{ fontSize: '0.85rem', textTransform: 'uppercase' }}>{slot}</div>
                  <ul className="data-list">
                    {items.map((item) => (
                      <li key={item.name}>
                        <span>
                          <strong>{item.name}</strong>
                          <div className="muted">{item.portionSuggestion}</div>
                          {item.ingredients?.length ? (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', marginTop: '0.25rem' }}>
                              {item.ingredients.map((ing) => (
                                <span key={ing.name} className="badge" style={{ backgroundColor: GROUP_COLOR[ing.group] ?? '#64748b' }}>{ing.name}</span>
                              ))}
                            </div>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            {plan.weeklyVarietyNotes ? <p className="muted" style={{ fontSize: '0.85rem' }}>{plan.weeklyVarietyNotes}</p> : null}
            {plan.nuances ? <p className="muted" style={{ fontSize: '0.85rem' }}>{plan.nuances}</p> : null}
          </div>
        ))}
        {content?.foodGuide ? (
          <div style={{ marginTop: '0.75rem', borderTop: '1px solid var(--border, #e5e7eb)', paddingTop: '0.75rem' }}>
            <strong>SKIDS food guide</strong>
            <div className="muted" style={{ whiteSpace: 'pre-wrap' }}>{content.foodGuide}</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
