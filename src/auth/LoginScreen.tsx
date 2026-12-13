/**
 * Parent sign-in screen: mobile number → 6-digit WhatsApp code (Cognito CUSTOM_AUTH).
 * After sign-in, returns to `next` (same-site paths only), so a parent who opened a
 * WhatsApp report link lands straight on that report. Parent-only — staff sign-in
 * lives in the staff app.
 */
import { useState } from 'react';
import { safeNextPath } from './cognito';
import { useSkidsAuth } from './session';

/** "9876543210", "09876543210" or "+91 98765 43210" → "+919876543210"; null if not an Indian mobile. */
export function normaliseIndianMobile(input: string): string | null {
  const digits = input.replace(/[\s-]/g, '').replace(/^\+?91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

export function LoginScreen({ next, onSignedIn }: { readonly next: string; readonly onSignedIn: (path: string) => void }) {
  const auth = useSkidsAuth();
  const target = safeNextPath(next);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [phoneInput, setPhoneInput] = useState('');
  const [phone, setPhone] = useState<string | null>(null);
  const [session, setSession] = useState<string | null>(null);
  const [code, setCode] = useState('');

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      const p = normaliseIndianMobile(phoneInput);
      if (!p) throw new Error('Enter a 10-digit Indian mobile number.');
      const r = await auth.signInParentOtp({ phoneE164: p });
      setPhone(p);
      setSession(r.session ?? null);
    });
  const verifyCode = () =>
    run(async () => {
      if (!phone || !session || !/^\d{6}$/.test(code)) throw new Error('Enter the 6-digit code from WhatsApp.');
      const r = await auth.signInParentOtp({ phoneE164: phone, otpCode: code, session });
      if (r.challengeRequired) {
        setSession(r.session ?? null);
        setCode('');
        throw new Error('That code did not match. Check WhatsApp and try again.');
      }
      onSignedIn(target);
    });

  return (
    <main className="app-main">
      <section className="card" style={{ maxWidth: 420, margin: '2rem auto' }}>
        <h2 style={{ marginTop: 0 }}>SKIDS Parent Portal</h2>
        {error ? <div className="error-banner" role="alert">{error}</div> : null}

        {!session ? (
          <div className="form-row">
            <label htmlFor="phone">Mobile number</label>
            <input id="phone" className="input" inputMode="tel" autoComplete="tel" value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} />
            <button type="button" className="btn" disabled={busy} onClick={sendCode}>
              Send code on WhatsApp
            </button>
          </div>
        ) : (
          <div className="form-row">
            <p className="muted">We sent a 6-digit code to WhatsApp on {phone}.</p>
            <label htmlFor="code">Code</label>
            <input id="code" className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            <button type="button" className="btn" disabled={busy} onClick={verifyCode}>
              Sign in
            </button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => (setSession(null), setCode(''))}>
              Use a different number
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
