const AWS_QR_CODE = /^[A-Z2-7]{16}$/;
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const LEGACY_PAIR = new RegExp(`^(${UUID})/(${UUID})$`, 'i');
const LEGACY_HOST = 'parents.skids.clinic';

export type ChildQrPayload =
  | { readonly kind: 'aws'; readonly code: string }
  | { readonly kind: 'legacy'; readonly legacyStudentId: string; readonly legacyScreeningId: string };

function awsCode(value: string): string | null {
  return AWS_QR_CODE.test(value) ? value : null;
}

function legacyPair(value: string): ChildQrPayload | null {
  const match = LEGACY_PAIR.exec(value);
  return match ? { kind: 'legacy', legacyStudentId: match[1]!.toLowerCase(), legacyScreeningId: match[2]!.toLowerCase() } : null;
}

/** Parses only the two QR contracts issued by SKIDS; arbitrary UUID-bearing URLs are rejected. */
export function parseChildQrPayload(input: string): ChildQrPayload | null {
  const raw = input.trim();
  const directAws = awsCode(raw.toUpperCase());
  if (directAws) return { kind: 'aws', code: directAws };
  const directLegacy = legacyPair(raw);
  if (directLegacy) return directLegacy;

  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== 'https:' || url.search || url.hash) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length === 2 && parts[0]?.toLowerCase() === 'q') {
    const code = awsCode(parts[1]!.toUpperCase());
    if (code) return { kind: 'aws', code };
  }
  if (url.hostname.toLowerCase() !== LEGACY_HOST) return null;
  return parts.length === 3 && parts[0]?.toLowerCase() === 'ops-screening'
    ? legacyPair(parts.slice(1).join('/'))
    : null;
}
