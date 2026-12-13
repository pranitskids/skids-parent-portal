/**
 * Pure, testable helpers for the parent portal screens.
 * Extracted from `skids-aws-platform/web/src/components/screen-utils.ts` (PAR-8):
 * the roster/catalogue CSV parsers stayed with the staff app.
 */
import { SkidsApiError } from '../api/client';

export interface PopupWindowLike {
  opener: unknown;
  location: { href: string };
  close(): void;
}

/**
 * Opens a blank tab synchronously inside the click gesture (so Safari/iOS popup blockers never block it),
 * fetches a fresh 15-minute presigned URL, and navigates the tab. If fetching fails, closes the blank tab.
 * Returns the fresh URL so callers can also display a fallback `<a target="_blank" rel="noopener noreferrer">`.
 */
export async function openFreshSignedUrl(
  fetchLink: () => Promise<{ readonly url: string }>,
  openWindow: (url: string, target: string) => PopupWindowLike | null = (u, t) =>
    typeof window !== 'undefined' ? (window.open(u, t) as PopupWindowLike | null) : null,
): Promise<string> {
  const popup = openWindow('', '_blank');
  if (popup) {
    try {
      popup.opener = null;
    } catch {
      // Ignore read-only opener in strict environments
    }
  }
  try {
    const { url } = await fetchLink();
    if (popup) {
      popup.location.href = url;
    }
    return url;
  } catch (err) {
    if (popup) {
      try {
        popup.close();
      } catch {
        // Ignore close errors
      }
    }
    throw err;
  }
}

export function formatApiError(err: unknown, fallback = 'Request failed'): string {
  if (err instanceof SkidsApiError) {
    let extra = '';
    if (err.isValidationError && Array.isArray(err.details)) {
      const issues = (err.details as Array<{ path?: string; message?: string }>)
        .map((i) => `${i.path || 'field'}: ${i.message || 'invalid'}`)
        .join('; ');
      if (issues) extra = ` (${issues})`;
    } else if (err.isChildMerged && err.details && typeof err.details === 'object' && 'intoChildId' in err.details) {
      extra = ` (Merged into child ID: ${String((err.details as { intoChildId: unknown }).intoChildId)})`;
    }
    const reqTag = err.requestId ? ` [Req: ${err.requestId}]` : '';
    return `${err.code} (HTTP ${err.status}): ${err.message}${extra}${reqTag}`;
  }
  return err instanceof Error ? err.message : fallback;
}
