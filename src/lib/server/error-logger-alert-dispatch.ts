/**
 * Alert dispatcher — pure, no `server-only`, no imports from supabase.
 *
 * Extracted from error-logger.ts so the end-to-end webhook delivery
 * path can be exercised by a node --test integration test against a
 * local HTTP server. The side-effecting wrapper in error-logger.ts
 * composes this with process.env + buildAlertPayload.
 *
 * Contract:
 *   • Never throws. All network / abort errors are swallowed.
 *   • Resolves after the response is received OR the timeout fires.
 *   • Timeout cannot leak the request past the deadline.
 */
import type { AlertPayload } from './error-logger-pure';

export async function dispatchAlert(
  url: string,
  payload: AlertPayload,
  timeoutMs: number,
): Promise<void> {
  if (!url) return;
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch {
    // never let an alert failure impact anything
  } finally {
    clearTimeout(t);
  }
}
