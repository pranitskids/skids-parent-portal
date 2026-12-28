export type RouteView =
  | { readonly kind: 'parent' }
  | { readonly kind: 'share'; readonly token: string }
  | { readonly kind: 'login' }
  | { readonly kind: 'qr'; readonly code: string; readonly finish: boolean }
  | { readonly kind: 'join'; readonly code: string };

/** The Blue Visa join link `/visa/<school-slug>?c=<code>`: the code (22 base64url characters), else 'invalid'. */
export function joinCodeFrom(search: string): string {
  const code = new URLSearchParams(search).get('c');
  return code && /^[\w-]{22}$/.test(code) ? code : 'invalid';
}

export function parsePathname(pathname: string, search = ''): RouteView {
  if (pathname.startsWith('/r/')) {
    const token = decodeURIComponent(pathname.slice('/r/'.length).replace(/\/+$/, ''));
    return { kind: 'share', token };
  }
  if (pathname.startsWith('/login')) return { kind: 'login' };
  // Student QR slip (/q/<code>) and the WhatsApp reply link (/q/<code>/in#<token>): public, before sign-in.
  const qr = /^\/q\/([A-Za-z2-7]{16})(\/in)?\/?$/.exec(pathname);
  if (qr) return { kind: 'qr', code: qr[1]!.toUpperCase(), finish: !!qr[2] };
  if (/^\/visa\/[^/]+\/?$/.test(pathname)) return { kind: 'join', code: joinCodeFrom(search) };
  // '/parent' and everything else lands on the parent home.
  return { kind: 'parent' };
}
