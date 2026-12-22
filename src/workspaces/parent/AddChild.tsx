// "Add your child" (owner, 15 Dec 2026): after the WhatsApp sign-in, a parent links a child with school + admission
// number + date of birth, like the old SKIDS app. The API runs the same claim rules as the QR slip.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { useSkidsAuth } from '../../auth/session';
import { parseChildQrPayload, type ChildQrPayload } from './qrPayload';

type School = { id: string; name: string; city: string | null };
type Message = { kind: 'error' | 'info'; text: string };
export function AddChild({ onLinked, onCancel }: { onLinked: () => void; onCancel?: () => void }) {
  const { api } = useSkidsAuth();
  const [schools, setSchools] = useState<readonly School[] | null>(null);
  const [schoolId, setSchoolId] = useState('');
  const [schoolSearch, setSchoolSearch] = useState('');
  const [schoolOpen, setSchoolOpen] = useState(false);
  const [admissionNo, setAdmissionNo] = useState('');
  const [dob, setDob] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [qrPayload, setQrPayload] = useState<ChildQrPayload | null>(null);
  const [qrVerifyOpen, setQrVerifyOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.parent().listAddChildSchools().then(
      (r) => setSchools([...r.schools].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))),
      () => setSchools([]),
    );
  }, [api]);

  const filteredSchools = useMemo(() => {
    const q = schoolSearch.trim().toLocaleLowerCase();
    return (schools ?? []).filter((s) => `${s.name} ${s.city ?? ''}`.toLocaleLowerCase().includes(q));
  }, [schools, schoolSearch]);
  const selectedSchool = schools?.find((s) => s.id === schoolId);
  const handleQrPayload = (payload: string) => {
    const parsed = parseChildQrPayload(payload);
    setScannerOpen(false);
    if (!parsed) {
      setQrPayload(null);
      setQrVerifyOpen(false);
      setMessage({ kind: 'error', text: 'This is not a recognised SKIDS child QR code.' });
      return;
    }
    setQrPayload(parsed);
    setQrVerifyOpen(true);
    setMessage({ kind: 'info', text: 'QR code recognised. Enter the child’s date of birth to verify and add this child.' });
  };

  useEffect(() => {
    if (!scannerOpen) return;
    let stopped = false;
    let stream: MediaStream | null = null;
    let frame = 0;
    const scan = () => {
      const video = videoRef.current, canvas = canvasRef.current;
      if (!stopped && video && canvas && video.readyState >= 2 && video.videoWidth > 0) {
        canvas.width = video.videoWidth; canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
        const image = ctx?.getImageData(0, 0, canvas.width, canvas.height);
        const result = image && jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });
        if (result) { handleQrPayload(result.data); return; }
      }
      if (!stopped) frame = requestAnimationFrame(scan);
    };
    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage({ kind: 'error', text: 'Camera access is unavailable. Use image upload or enter the details manually.' });
      return;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }).then((next) => {
      if (stopped) return next.getTracks().forEach((track) => track.stop());
      stream = next;
      const video = videoRef.current;
      if (!video) return next.getTracks().forEach((track) => track.stop());
      video.srcObject = next;
      void video.play().then(() => {
        if (!stopped) frame = requestAnimationFrame(scan);
      }).catch(() => {
        next.getTracks().forEach((track) => track.stop());
        stream = null;
        setMessage({ kind: 'error', text: 'Camera access is unavailable. Use image upload or enter the details manually.' });
      });
    }).catch(() => setMessage({ kind: 'error', text: 'Camera access is unavailable. Use image upload or enter the details manually.' }));
    return () => { stopped = true; cancelAnimationFrame(frame); stream?.getTracks().forEach((track) => track.stop()); };
  }, [scannerOpen]);

  const uploadQr = async (file: File) => {
    setScanBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const image = new Image(); image.src = url; await image.decode();
      const canvas = canvasRef.current ?? document.createElement('canvas');
      canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx?.drawImage(image, 0, 0);
      const pixels = ctx?.getImageData(0, 0, canvas.width, canvas.height);
      const result = pixels && jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'attemptBoth' });
      if (result) handleQrPayload(result.data);
      else setMessage({ kind: 'error', text: 'No valid QR code was found in that image.' });
    } catch { setMessage({ kind: 'error', text: 'That image could not be read. Try another QR image.' }); }
    finally { URL.revokeObjectURL(url); setScanBusy(false); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dob || (!qrPayload && (!schoolId || !admissionNo.trim()))) return setMessage({ kind: 'error', text: qrPayload ? 'Enter the child date of birth.' : 'Choose the school and fill in both boxes.' });
    setBusy(true);
    setMessage(null);
    try {
      const r = qrPayload
        ? await api.parent().addChildByQr(qrPayload.kind === 'aws' ? { code: qrPayload.code, dob } : { legacyStudentId: qrPayload.legacyStudentId, legacyScreeningId: qrPayload.legacyScreeningId, dob })
        : await api.parent().addChild({ schoolId, admissionNo: admissionNo.trim(), dob });
      if (r.status === 'linked') return onLinked();
      setQrVerifyOpen(Boolean(qrPayload));
      setMessage({
        kind: 'info',
        text:
          r.status === 'queued'
            ? 'Two numbers are already linked to this child, so SKIDS will check and link yours. We will message you on WhatsApp.'
            : 'We could not link this child automatically. Please call SKIDS and we will help you.',
      });
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message || 'Something went wrong. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="add-child-form" onSubmit={submit}>
      <h3 style={{ margin: 0 }}>Add your child</h3>
      <p className="muted add-child-intro">Use the school-provided admission number and date of birth to link your child.</p>
      {!qrPayload && <>
        <div className="add-child-qr-actions">
          <button className="btn" type="button" onClick={() => setScannerOpen(true)} disabled={scanBusy}>Scan QR Code</button>
          <button className="btn btn-secondary" type="button" onClick={() => uploadRef.current?.click()} disabled={scanBusy}>Upload QR Code</button>
          <input ref={uploadRef} className="visually-hidden" type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadQr(file); e.currentTarget.value = ''; }} />
        </div>
        <label htmlFor="ac-school">School</label>
        <div className="school-picker">
          <button id="ac-school" className="input school-picker-button" type="button" aria-expanded={schoolOpen} onClick={() => setSchoolOpen((v) => !v)} disabled={!schools}>{selectedSchool ? `${selectedSchool.name}${selectedSchool.city ? `, ${selectedSchool.city}` : ''}` : schools ? 'Choose the school' : 'Loading…'}</button>
          {schoolOpen && <div className="school-picker-menu"><input className="input" autoFocus placeholder="Search schools" value={schoolSearch} onChange={(e) => setSchoolSearch(e.target.value)} /><div className="school-picker-options" role="listbox">{filteredSchools.map((s) => <button key={s.id} type="button" role="option" aria-selected={s.id === schoolId} onClick={() => { setSchoolId(s.id); setSchoolOpen(false); setSchoolSearch(''); }}>{s.name}{s.city ? `, ${s.city}` : ''}</button>)}{!filteredSchools.length && <span className="muted">No schools found.</span>}</div></div>}
        </div>
        <label htmlFor="ac-adm">Admission number</label>
        <input id="ac-adm" className="input" autoComplete="off" value={admissionNo} onChange={(e) => setAdmissionNo(e.target.value)} maxLength={60} />
        <label htmlFor="ac-dob">Child's date of birth</label>
        <input id="ac-dob" className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} max={new Date().toISOString().slice(0, 10)} />
        {message && <p role={message.kind === 'error' ? 'alert' : 'status'} className={`add-child-message ${message.kind}`}>{message.text}</p>}
        <button className="btn" type="submit" disabled={busy}>{busy ? 'Checking…' : 'Add child'}</button>
      </>}
      {qrPayload && qrVerifyOpen && <div className="qr-modal" role="dialog" aria-modal="true" aria-labelledby="qr-verify-title">
        <div className="qr-modal-card">
          <button className="qr-modal-close" type="button" onClick={() => { setQrPayload(null); setQrVerifyOpen(false); setDob(''); setMessage(null); }} aria-label="Cancel QR verification">×</button>
          <h3 id="qr-verify-title">Verify your child</h3>
          <p className="muted">QR code recognised. Enter the child’s date of birth to verify and add the child.</p>
          <label htmlFor="qr-dob">Child's date of birth</label>
          <input id="qr-dob" className="input" type="date" autoFocus value={dob} onChange={(e) => setDob(e.target.value)} max={new Date().toISOString().slice(0, 10)} />
          {message && <p role={message.kind === 'error' ? 'alert' : 'status'} className={`add-child-message ${message.kind}`}>{message.text}</p>}
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Checking…' : 'Verify & Add Child'}</button>
        </div>
      </div>}
      {onCancel && <button className="link" type="button" onClick={onCancel}>Cancel</button>}
      {scannerOpen && <div className="qr-modal" role="dialog" aria-modal="true" aria-label="Scan QR code">
        <div className="qr-modal-card">
          <button className="qr-modal-close" type="button" onClick={() => setScannerOpen(false)} aria-label="Close QR scanner">×</button>
          <h3>Scan QR Code</h3>
          <video ref={videoRef} playsInline muted />
          <canvas ref={canvasRef} className="visually-hidden" />
          <p className="muted">Allow camera access and hold the QR slip inside the frame.</p>
        </div>
      </div>}
    </form>
  );
}
