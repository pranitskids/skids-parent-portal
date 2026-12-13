export type RouteView =
  | { readonly kind: 'parent' }
  | { readonly kind: 'share'; readonly token: string }
  | { readonly kind: 'login' };

export function parsePathname(pathname: string): RouteView {
  if (pathname.startsWith('/r/')) {
    const token = decodeURIComponent(pathname.slice('/r/'.length).replace(/\/+$/, ''));
    return { kind: 'share', token };
  }
  if (pathname.startsWith('/login')) return { kind: 'login' };
  // '/parent' and everything else lands on the parent home.
  return { kind: 'parent' };
}
