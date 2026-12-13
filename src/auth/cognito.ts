/**
 * Parent sign-in against the SKIDS Cognito pool (ap-south-1 only).
 * CUSTOM_AUTH + WhatsApp OTP (the platform's define/create/verify triggers), as two plain Cognito API calls.
 * Tokens live in memory + sessionStorage only (never localStorage). The ID token is what the API Gateway
 * authorizer accepts (its audience is this app client).
 * Extracted from `skids-aws-platform/web/src/auth/cognito.ts` (PAR-8) — staff SRP sign-in stays in the
 * staff app; this portal is parent-only.
 */

export interface CognitoConfig {
  readonly userPoolId: string;
  readonly clientId: string;
}

/** Reads the build-time config; refuses a pool outside Mumbai (ADR-0001). null = sign-in not configured. */
export function cognitoConfig(env: Record<string, string | undefined> = import.meta.env): CognitoConfig | null {
  const userPoolId = env.VITE_COGNITO_USER_POOL_ID?.trim();
  const clientId = env.VITE_COGNITO_CLIENT_ID?.trim();
  if (!userPoolId || !clientId) return null;
  if (!/^ap-south-1_[A-Za-z0-9]+$/.test(userPoolId)) throw new Error('VITE_COGNITO_USER_POOL_ID must be an ap-south-1 pool');
  return { userPoolId, clientId };
}

/** After sign-in, only return to a path on this site (no `//host`, no scheme): blocks open redirects. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\') || /[\r\n]/.test(next)) return '/';
  return next;
}

// ---- Parents: CUSTOM_AUTH (WhatsApp OTP) -------------------------------------------------------------------------

const ENDPOINT = 'https://cognito-idp.ap-south-1.amazonaws.com/';
const OTP_METADATA = { authMethod: 'whatsapp_otp' };

export type OtpStep =
  | { readonly kind: 'code_sent'; readonly session: string }
  | { readonly kind: 'signed_in'; readonly idToken: string };

async function cognitoCall(fetchFn: typeof fetch, target: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetchFn(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': `AWSCognitoIdentityProviderService.${target}` },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const type = String(json.__type ?? 'CognitoError').split('#').pop();
    throw Object.assign(new Error(type === 'NotAuthorizedException' ? 'Sign-in failed. Request a new code.' : 'Sign-in is unavailable right now.'), { name: type });
  }
  return json;
}

function stepFrom(json: Record<string, unknown>): OtpStep {
  const result = json.AuthenticationResult as { IdToken?: string } | undefined;
  if (result?.IdToken) return { kind: 'signed_in', idToken: result.IdToken };
  if (json.ChallengeName === 'CUSTOM_CHALLENGE' && typeof json.Session === 'string') return { kind: 'code_sent', session: json.Session };
  throw new Error('Unexpected sign-in response');
}

/** Step 1: ask for a WhatsApp code. Always looks the same whether or not the number is registered (no oracle). */
export async function startParentOtp(cfg: CognitoConfig, phoneE164: string, fetchFn: typeof fetch = fetch): Promise<OtpStep> {
  return stepFrom(
    await cognitoCall(fetchFn, 'InitiateAuth', {
      AuthFlow: 'CUSTOM_AUTH',
      ClientId: cfg.clientId,
      AuthParameters: { USERNAME: phoneE164 },
      ClientMetadata: OTP_METADATA,
    }),
  );
}

/** Step 2: answer with the code. A wrong code returns a fresh `code_sent` step (Cognito allows 3 tries). */
export async function answerParentOtp(cfg: CognitoConfig, phoneE164: string, code: string, session: string, fetchFn: typeof fetch = fetch): Promise<OtpStep> {
  return stepFrom(
    await cognitoCall(fetchFn, 'RespondToAuthChallenge', {
      ChallengeName: 'CUSTOM_CHALLENGE',
      ClientId: cfg.clientId,
      Session: session,
      ChallengeResponses: { USERNAME: phoneE164, ANSWER: code },
      ClientMetadata: OTP_METADATA,
    }),
  );
}
