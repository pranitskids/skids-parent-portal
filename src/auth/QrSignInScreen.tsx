/**
 * Student QR sign-in (docs/specs/PARENT-QR-SIGNIN.md). Two addresses:
 *   /q/<code>      the QR on the slip: WhatsApp button (or the 6-digit code form), chosen by the school's mode
 *   /q/<code>/in   the link SKIDS sends back on WhatsApp; the one-time token is after the # (never sent to a server log)
 * Both end in the same "claim" step (child's DOB the first time), then Cognito sign-in with the token, then /parent.
 *
 * Owner of this file: Aditya. Wording lives in COPY below; add a Hindi block next to `en` when it is approved.
 */
import { useEffect, useState } from 'react';
import { cognitoConfig, signInParentWithLinkToken } from './cognito';
import { normaliseIndianMobile } from './LoginScreen';
import { useSkidsAuth } from './session';

const COPY = {
  en: {
    title: "Your child's SKIDS health report",
    tapIntro: 'Tap the button. WhatsApp opens with a message ready. Press Send, and we reply with your link.',
    tapButton: 'Open WhatsApp',
    useCode: 'No WhatsApp on this phone? Get a code instead',
    useTap: 'Use WhatsApp instead',
    phoneLabel: 'Your mobile number',
    sendCode: 'Send code on WhatsApp',
    codeLabel: '6-digit code from WhatsApp',
    verify: 'Continue',
    dobIntro: "First time only: enter your child's date of birth.",
    dobLabel: 'Date of birth',
    working: 'Signing you in…',
    queued: 'Thank you. This child already has two numbers linked. SKIDS will check and confirm with the school.',
    blocked: 'This number cannot be linked from the QR code. Please use the number you gave the school, or call SKIDS.',
    badCode: 'This QR code is not valid. Ask the school for a new slip.',
    noLink: 'This link is not complete. Send the WhatsApp message again.',
  },
};
const t = COPY.en;

type Api = { status: number; body: Record<string, unknown> };
async function post(path: string, body: unknown): Promise<Api> {
  const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}
const errorText = (r: Api) => String((r.body.error as string | undefined) ?? 'Something went wrong. Please try again.');

/** The wa.me link the QR button opens: SKIDS's WhatsApp number (VITE_SKIDS_WHATSAPP_NUMBER, digits) + "LEAP <code>". */
export function whatsappLink(number: string | undefined, code: string): string | null {
  const digits = (number ?? '').replace(/\D/g, '');
  return /^91[6-9]\d{9}$/.test(digits) ? `https://wa.me/${digits}?text=${encodeURIComponent(`LEAP ${code}`)}` : null;
}

export function QrSignInScreen({ code, finish, onSignedIn }: { readonly code: string; readonly finish: boolean; readonly onSignedIn: (path: string) => void }) {
  const auth = useSkidsAuth();
  const [step, setStep] = useState<'loading' | 'tap' | 'phone' | 'otp' | 'dob' | 'working' | 'done'>(finish ? 'working' : 'loading');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [dob, setDob] = useState('');
  const [mode, setMode] = useState<string | null>(null);
  const wa = whatsappLink(import.meta.env.VITE_SKIDS_WHATSAPP_NUMBER as string | undefined, code);
  const base = `/api/public/qr/${encodeURIComponent(code)}`;

  const claim = async (tok: string, withDob?: string) => {
    setError(null);
    setStep('working');
    const r = await post(`${base}/claim`, withDob ? { token: tok, dob: withDob } : { token: tok });
    const status = r.body.status;
    if (status === 'ready') {
      const cfg = cognitoConfig();
      if (!cfg) throw new Error('Sign-in is not configured for this build.');
      auth.setIdToken(await signInParentWithLinkToken(cfg, String(r.body.username), tok));
      setStep('done');
      onSignedIn('/parent');
    } else if (status === 'dob_required') setStep('dob');
    else if (status === 'queued') (setMessage(t.queued), setStep('done'));
    else if (status === 'blocked') (setMessage(t.blocked), setStep('done'));
    else (setError(errorText(r)), setStep(r.status === 403 ? 'dob' : 'done'));
  };
  const run = (fn: () => Promise<void>) => fn().catch((e: unknown) => (setError(e instanceof Error ? e.message : 'Something went wrong.'), setStep('done')));

  useEffect(() => {
    if (finish) {
      // Take the token from the # and wipe it from the address bar, so it isn't left in history or a screenshot.
      const tok = window.location.hash.slice(1);
      window.history.replaceState(null, '', window.location.pathname);
      if (!/^[A-Za-z0-9_-]{43}$/.test(tok)) return (setMessage(t.noLink), setStep('done'));
      setToken(tok);
      void run(() => claim(tok));
      return;
    }
    fetch(base)
      .then(async (res) => {
        if (!res.ok) return (setMessage(t.badCode), setStep('done'));
        const { mode: m } = (await res.json()) as { mode: string };
        setMode(m);
        setStep(m === 'whatsapp_tap' && wa ? 'tap' : 'phone');
      })
      .catch(() => (setError('Could not reach SKIDS. Check your internet and try again.'), setStep('done')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, finish]);

  const sendCode = () =>
    run(async () => {
      const p = normaliseIndianMobile(phone);
      if (!p) return setError('Enter a 10-digit Indian mobile number.');
      const r = await post(`${base}/otp`, { phone: p });
      if (r.status !== 200) return setError(errorText(r));
      setToken(String(r.body.token));
      setError(null);
      setStep('otp');
    });
  const verifyCode = () =>
    run(async () => {
      if (!token || !/^\d{6}$/.test(otp)) return setError('Enter the 6-digit code from WhatsApp.');
      const r = await post(`${base}/otp/verify`, { token, otp });
      if (r.status !== 200) return (setError(errorText(r)), setOtp(''));
      await claim(token);
    });

  return (
    <main className="app-main">
      <section className="card" style={{ maxWidth: 440, margin: '2rem auto', fontSize: '1.1rem' }}>
        <h1 style={{ fontSize: '1.4rem' }}>{t.title}</h1>
        {error ? <div className="error-banner" role="alert">{error}</div> : null}
        {message ? <p>{message}</p> : null}

        {step === 'loading' || step === 'working' ? <p className="muted">{t.working}</p> : null}

        {step === 'tap' && wa ? (
          <div className="form-row">
            <p>{t.tapIntro}</p>
            <a className="btn" href={wa} target="_blank" rel="noreferrer" style={{ padding: '1rem', textAlign: 'center' }}>{t.tapButton}</a>
            <button type="button" className="btn btn-secondary" onClick={() => setStep('phone')}>{t.useCode}</button>
          </div>
        ) : null}

        {step === 'phone' ? (
          <div className="form-row">
            <label htmlFor="qr-phone">{t.phoneLabel}</label>
            <input id="qr-phone" className="input" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <button type="button" className="btn" onClick={sendCode}>{t.sendCode}</button>
            {mode === 'whatsapp_tap' && wa ? <button type="button" className="btn btn-secondary" onClick={() => setStep('tap')}>{t.useTap}</button> : null}
          </div>
        ) : null}

        {step === 'otp' ? (
          <div className="form-row">
            <label htmlFor="qr-otp">{t.codeLabel}</label>
            <input id="qr-otp" className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
            <button type="button" className="btn" onClick={verifyCode}>{t.verify}</button>
          </div>
        ) : null}

        {step === 'dob' && token ? (
          <div className="form-row">
            <p>{t.dobIntro}</p>
            <label htmlFor="qr-dob">{t.dobLabel}</label>
            <input id="qr-dob" className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
            <button type="button" className="btn" disabled={!dob} onClick={() => run(() => claim(token, dob))}>{t.verify}</button>
          </div>
        ) : null}
      </section>
    </main>
  );
}
