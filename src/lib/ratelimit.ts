// In-memory rate limiter. Dev-grade. A real deployment should use a shared store.
const buckets = new Map<string, { tokens: number; updatedAt: number }>();

export function allow(key: string, maxPerWindow: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b) {
    buckets.set(key, { tokens: maxPerWindow - 1, updatedAt: now });
    return true;
  }
  const elapsed = now - b.updatedAt;
  const refill = (elapsed / windowMs) * maxPerWindow;
  const tokens = Math.min(maxPerWindow, b.tokens + refill);
  if (tokens < 1) {
    buckets.set(key, { tokens, updatedAt: now });
    return false;
  }
  buckets.set(key, { tokens: tokens - 1, updatedAt: now });
  return true;
}
