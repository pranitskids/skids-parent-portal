/**
 * Authentication & Session Context for the SKIDS Parent Portal.
 *
 * - Production / Staging:
 *   - Sends the Cognito **ID token** as `Authorization: Bearer <idToken>`.
 *   - Keeps tokens in memory + `sessionStorage` only (NEVER `localStorage`).
 * - Local Dev (`import.meta.env.DEV` only, dead-code-eliminated from production builds):
 *   - Fetches `/local-dev/context` from the platform's `scripts/dev-local.ts` and injects the
 *     laptop-only `x-test-parent-otp-sub` header so the seeded dev parent works without Cognito.
 *
 * Extracted from `skids-aws-platform/web/src/auth/session.tsx` (PAR-8) — staff personas,
 * staff SRP sign-in and role switching stay in the staff app; this portal is parent-only.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createSkidsApiClient, type SkidsApiClient } from '../api/client';
import { isLocalDevMode } from '../config/runtime';
import type { AuthScope } from '../api/types';
import { answerParentOtp, cognitoConfig, startParentOtp } from './cognito';

const ID_TOKEN_SESSION_KEY = 'skids_parent_id_token';

export interface LocalDevParentContext {
  readonly sub: string;
  readonly name: string;
  readonly phone: string;
  readonly childId: string;
  readonly childName: string;
  readonly childDob: string;
}

export interface LocalDevWorldContext {
  readonly parent: LocalDevParentContext;
}

export interface ActivePersona {
  readonly kind: 'parent';
  readonly roleKey: 'parent';
  readonly parentSub: string;
  readonly childId: string;
  readonly childDob: string;
  readonly parentPhone: string;
}

export interface DevControls {
  readonly world: LocalDevWorldContext | null;
  readonly loadingWorld: boolean;
  readonly worldError: string | null;
  reloadWorld(): Promise<void>;
  updateField<K extends 'childId' | 'childDob' | 'parentPhone'>(key: K, value: string): void;
}

export interface AuthContextValue {
  readonly persona: ActivePersona;
  /** true once a Cognito ID token is held (memory + sessionStorage), or in dev:local. */
  readonly signedIn: boolean;
  readonly api: SkidsApiClient;
  /** Returns the Cognito ID token from memory / sessionStorage (never localStorage). */
  getIdToken(): Promise<string | null>;
  /** Stores or clears the Cognito ID token in memory + sessionStorage. */
  setIdToken(idToken: string | null): void;
  /** Parent Cognito CUSTOM_AUTH WhatsApp OTP. Call with the phone to send a code, then with code + session. */
  signInParentOtp(params: {
    readonly phoneE164: string;
    readonly otpCode?: string;
    readonly session?: string;
  }): Promise<{ readonly challengeRequired: boolean; readonly session?: string }>;
  /** Clears session token from memory and sessionStorage. */
  signOut(): Promise<void>;
  /** Populated only when `import.meta.env.DEV` is true; always `null` in production builds. */
  readonly devControls: DevControls | null;
}

const DEFAULT_PERSONA: ActivePersona = {
  kind: 'parent',
  roleKey: 'parent',
  parentSub: '',
  childId: '',
  childDob: '2019-05-14',
  parentPhone: '+919876543210',
};

function readSessionStorageToken(): string | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage.getItem(ID_TOKEN_SESSION_KEY) : null;
  } catch {
    return null;
  }
}

function writeSessionStorageToken(token: string | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (token) {
      window.sessionStorage.setItem(ID_TOKEN_SESSION_KEY, token);
    } else {
      window.sessionStorage.removeItem(ID_TOKEN_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors in restricted webviews
  }
}

/**
 * Pure helper exported for unit testing: builds outgoing auth headers for a request scope.
 * The dev-header branch is gated strictly by `import.meta.env.DEV`, so production builds strip it.
 */
export function buildAuthHeadersForScope(
  scope: AuthScope,
  idToken: string | null,
  persona: Pick<ActivePersona, 'parentSub'>,
  isDev: boolean = import.meta.env.MODE === 'development',
): Record<string, string> {
  if (scope === 'public') return {};

  if (idToken) {
    return { authorization: `Bearer ${idToken}` };
  }

  if (import.meta.env.MODE === 'development' && isLocalDevMode() && isDev) {
    if ((scope === 'parent' || scope === 'family') && persona.parentSub) {
      return { 'x-test-parent-otp-sub': persona.parentSub };
    }
  }

  return {};
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { readonly children: React.ReactNode }) {
  const [idTokenState, setIdTokenState] = useState<string | null>(() => readSessionStorageToken());
  const [persona, setPersona] = useState<ActivePersona>(DEFAULT_PERSONA);
  const [world, setWorld] = useState<LocalDevWorldContext | null>(null);
  const [loadingWorld, setLoadingWorld] = useState<boolean>(false);
  const [worldError, setWorldError] = useState<string | null>(null);

  const idTokenRef = useRef<string | null>(idTokenState);
  idTokenRef.current = idTokenState;
  const personaRef = useRef<ActivePersona>(persona);
  personaRef.current = persona;

  const setIdToken = useCallback((token: string | null) => {
    idTokenRef.current = token;
    setIdTokenState(token);
    writeSessionStorageToken(token);
  }, []);

  const getIdToken = useCallback(async () => idTokenRef.current, []);

  // W-2: real Cognito sign-in. Without VITE_COGNITO_* (e.g. dev:local) these refuse with a clear message.
  const cfg = useMemo(() => cognitoConfig(), []);
  const requireCfg = () => {
    if (!cfg) throw new Error('Sign-in is not configured for this build (VITE_COGNITO_USER_POOL_ID / VITE_COGNITO_CLIENT_ID).');
    return cfg;
  };

  const signInParentOtp = useCallback(
    async (params: { readonly phoneE164: string; readonly otpCode?: string; readonly session?: string }) => {
      const c = requireCfg();
      // Any number can sign in: first make sure it has a login (sends nothing, same reply for every number). Never
      // blocks: if it fails, the OTP step below still runs and simply sends nothing, as before.
      if (!(params.otpCode && params.session)) {
        await fetch('/api/public/parent-signin', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ phone: params.phoneE164 }),
        }).catch(() => undefined);
      }
      const step =
        params.otpCode && params.session
          ? await answerParentOtp(c, params.phoneE164, params.otpCode, params.session)
          : await startParentOtp(c, params.phoneE164);
      if (step.kind === 'signed_in') {
        setPersona((prev) => ({ ...prev, kind: 'parent', roleKey: 'parent' }));
        setIdToken(step.idToken);
        return { challengeRequired: false };
      }
      return { challengeRequired: true, session: step.session };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cfg, setIdToken],
  );

  const signOut = useCallback(async () => {
    setIdToken(null);
    setPersona(DEFAULT_PERSONA);
  }, [setIdToken]);

  const reloadWorld = useCallback(async () => {
    if (import.meta.env.MODE === 'development' && isLocalDevMode()) {
      setLoadingWorld(true);
      setWorldError(null);
      try {
        const res = await fetch('/local-dev/context', { headers: { accept: 'application/json' } });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} loading local dev context (is 'bun run dev:local' running?)`);
        }
        // The platform dev:local context carries staff + parent; only the parent section is used here.
        const ctx = (await res.json()) as { readonly parent: LocalDevParentContext };
        setWorld(ctx as LocalDevWorldContext);
        setPersona((prev) => ({
          ...prev,
          parentSub: ctx.parent.sub,
          childId: ctx.parent.childId,
          childDob: ctx.parent.childDob,
          parentPhone: ctx.parent.phone,
        }));
      } catch (err) {
        setWorldError(err instanceof Error ? err.message : 'Unable to connect to dev:local');
      } finally {
        setLoadingWorld(false);
      }
    }
  }, []);

  useEffect(() => {
    if (isLocalDevMode()) {
      void reloadWorld();
    }
  }, [reloadWorld]);

  const api = useMemo(
    () =>
      createSkidsApiClient({
        getAuthHeaders: (scope) => buildAuthHeadersForScope(scope, idTokenRef.current, personaRef.current),
      }),
    [],
  );

  const devControls: DevControls | null = isLocalDevMode()
    ? {
        world,
        loadingWorld,
        worldError,
        reloadWorld,
        updateField: (key, value) => {
          setPersona((prev) => ({ ...prev, [key]: value }));
        },
      }
    : null;

  const signedIn = idTokenState !== null || (isLocalDevMode() && persona.parentSub !== '');

  const value = useMemo<AuthContextValue>(
    () => ({
      persona,
      signedIn,
      api,
      getIdToken,
      setIdToken,
      signInParentOtp,
      signOut,
      devControls,
    }),
    [persona, signedIn, api, getIdToken, setIdToken, signInParentOtp, signOut, devControls],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useSkidsAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useSkidsAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
