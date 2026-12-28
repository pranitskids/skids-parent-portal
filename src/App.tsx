import React, { useEffect, useState } from 'react';
import { AuthProvider, useSkidsAuth } from './auth/session';
import { LoginScreen } from './auth/LoginScreen';
import { QrSignInScreen } from './auth/QrSignInScreen';
import { ParentStarterScreen } from './workspaces/parent/ParentStarterScreen';
import { FamilyShareScreen } from './workspaces/parent/FamilyShareScreen';
import { VisaJoin } from './workspaces/parent/VisaJoin';
import { parsePathname, type RouteView } from './app/routing';
import { isLocalDevMode } from './config/runtime';

function AppShell() {
  const { signedIn, signOut } = useSkidsAuth();
  const localDevMode = isLocalDevMode();
  const [route, setRoute] = useState<RouteView>(() =>
    parsePathname(typeof window !== 'undefined' ? window.location.pathname : '/', typeof window !== 'undefined' ? window.location.search : ''),
  );

  useEffect(() => {
    const onPopState = () => setRoute(parsePathname(window.location.pathname, window.location.search));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (path: string) => {
    window.history.pushState(null, '', path);
    setRoute(parsePathname(window.location.pathname, window.location.search));
  };

  if (route.kind === 'qr') {
    return <QrSignInScreen key={`${route.code}${route.finish}`} code={route.code} finish={route.finish} onSignedIn={(path) => navigate(path)} />;
  }

  // Outside dev:local every screen needs a Cognito sign-in. Remember where the parent was going
  // (usually the WhatsApp report link /r/<token>) and come back to it afterwards.
  if (!localDevMode && !signedIn) {
    const params = new URLSearchParams(window.location.search);
    const next = route.kind === 'login' ? (params.get('next') ?? '/') : window.location.pathname + window.location.search;
    return <LoginScreen next={next} onSignedIn={(path) => navigate(path)} />;
  }

  return (
    <div className="app-shell parent-shell">
      <header className="app-header parent-header">
        <div>
          <div className="page-context">SKIDS Parent Portal</div>
          <div className="page-context-subtitle">
            {route.kind === 'share' ? 'Shared family report' : 'Reports, Life Record & Dr. SKIDS'}
          </div>
        </div>
        <div className="header-status">
          {route.kind !== 'share' ? (
            <button type="button" className="sign-out-btn" onClick={() => void signOut()}>
              Sign out
            </button>
          ) : null}
        </div>
      </header>
      <main className="app-main">
        {route.kind === 'parent' ? <ParentStarterScreen /> : null}
        {route.kind === 'join' ? <VisaJoin code={route.code} done={() => navigate('/parent')} /> : null}
        {route.kind === 'share' ? <FamilyShareScreen token={route.token} /> : null}
        {route.kind === 'login' ? (
          <LoginScreen next={new URLSearchParams(window.location.search).get('next') ?? '/'} onSignedIn={(path) => navigate(path)} />
        ) : null}
      </main>
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
