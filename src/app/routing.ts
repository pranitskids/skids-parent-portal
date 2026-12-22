export type RouteView =
  | { readonly kind: 'parent' }
  | { readonly kind: 'share'; readonly token: string }
  | { readonly kind: 'login' }
  | { readonly kind: 'qr'; readonly code: string; readonly finish: boolean };

export function parsePathname(pathname: string): RouteView {
  if (pathname.startsWith('/r/')) {
    const token = decodeURIComponent(pathname.slice('/r/'.length).replace(/\/+$/, ''));
    return { kind: 'share', token };
  }
  if (pathname.startsWith('/login')) return { kind: 'login' };
  // Student QR slip (/q/<code>) and the WhatsApp reply link (/q/<code>/in#<token>): public, before sign-in.
  const qr = /^\/q\/([A-Za-z2-7]{16})(\/in)?\/?$/.exec(pathname);
  if (qr) return { kind: 'qr', code: qr[1]!.toUpperCase(), finish: !!qr[2] };
  // '/parent' and everything else lands on the parent home.
  return { kind: 'parent' };
}
