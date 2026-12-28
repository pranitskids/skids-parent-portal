import React, { useEffect, useState } from 'react';
import { SkidsApiError } from '../../api/client';
import { useSkidsAuth } from '../../auth/session';
import type { JoinChild, JoinLink } from '../../api/types';
import { AddChild } from './AddChild';

/** Blue Visa join link: a signed-in parent adds a child who was not screened (sibling, staff child, missed screening). */
export function VisaJoin({ code, done }: { code: string; done: (childId?: string) => void }) {
  const { api } = useSkidsAuth();
  const [link, setLink] = useState<JoinLink>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [screened, setScreened] = useState(false);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (code === 'invalid') { setLink({ active: false }); return; }
    let active = true;
    api.parent().joinLink(code).then((r) => { if (active) setLink(r); },
      () => { if (active) setError('Could not open this invitation. Please try again.'); });
    return () => { active = false; };
  }, [api, code]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      const result = await api.parent().joinVisa(code, {
        firstName: String(form.get('firstName')), lastName: String(form.get('lastName')), dob: String(form.get('dob')),
        gender: form.get('gender') as JoinChild['gender'], reason: form.get('reason') as JoinChild['reason'],
        classGrade: String(form.get('classGrade') ?? ''), consent: form.has('consent'),
      });
      done(result.childId);
    } catch (err) {
      if (err instanceof SkidsApiError) {
        if (err.code === 'ALREADY_SCREENED') setScreened(true);
        if (err.code === 'JOIN_INACTIVE') setLink({ active: false });
        if (err.status === 429) setBlocked(true);
        setError(err.message);
      } else setError('Could not add your child. Please try again.');
    } finally { setBusy(false); }
  }

  let body: React.ReactNode;
  if (screened) body = <><p role="status">{error}</p><AddChild onLinked={() => done()} onCancel={() => done()} /></>;
  else if (!link?.active) body = <><p role="status">{link ? 'This link is no longer active. Please ask the school.' : error || 'Opening invitation…'}</p>
    <button type="button" className="btn btn-secondary" onClick={() => done()}>Go to SKIDS</button></>;
  else body = <JoinForm link={link} submit={submit} error={error} disabled={busy || blocked} cancel={() => done()} />;
  return <section className="parent-surface" aria-label="SKIDS Blue Visa"><div className="card">{body}</div></section>;
}

export function JoinForm({ link, submit, error, disabled, cancel }: {
  link: Extract<JoinLink, { active: true }>; submit: React.FormEventHandler<HTMLFormElement>;
  error: string; disabled: boolean; cancel: () => void;
}) {
  return <form className="add-child-form join-form" onSubmit={submit}>
    <header>
      <div className="muted">{link.school}</div>
      <h2>SKIDS Blue Visa</h2>
      <h3>Add your child</h3>
      <p className="muted">Book a head-to-toe screening and first consultation at {link.clinic}.</p>
    </header>
    <div className="join-fields">
      <label>First name<input className="input" name="firstName" required maxLength={80} /></label>
      <label>Last name<input className="input" name="lastName" required maxLength={80} /></label>
      <label>Date of birth<input className="input" name="dob" type="date" required max={new Date().toISOString().slice(0, 10)} /></label>
      <label>Sex<select className="input" name="gender" required defaultValue="">
        <option disabled value="">Select sex</option><option value="F">Female</option><option value="M">Male</option><option value="O">Other</option>
      </select></label>
      <label>Group<select className="input" name="reason" required defaultValue="">
        <option disabled value="">Select group</option><option value="not_screened">Student who missed screening</option>
        <option value="staff_child">Child of school staff</option><option value="sibling">Sibling of a screened student</option>
      </select></label>
      <label>Class (optional)<input className="input" name="classGrade" maxLength={40} /></label>
    </div>
    <label className="join-consent"><input type="checkbox" required name="consent" /> <span>I am this child’s parent or guardian and consent to SKIDS using these details for Visa membership and health content. Screening requires separate consent.</span></label>
    {error && <p role="alert" className="error-banner">{error}</p>}
    <div className="join-actions">
      <button className="btn" type="submit" disabled={disabled}>Add child and get Blue Visa</button>
      <button className="btn btn-secondary" type="button" onClick={cancel}>Cancel</button>
    </div>
  </form>;
}
