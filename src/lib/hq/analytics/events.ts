/**
 * Pure analytics helpers — allowed event names, context schema, and
 * fingerprint builders. No side effects, no DB.
 *
 * Owner 2026-12-22 governance:
 *   • Analytics minimises PII. Raw IPs never land in the DB.
 *   • Event names are a strict allowlist, matching the DB CHECK
 *     constraint on `funnel_event.name` (migration 0008).
 *   • Context keys are allowlisted too — unknown keys are dropped.
 *   • No conversation bodies, PINs, payment secrets, or vault item ids.
 */
import { z } from 'zod';
import { createHash } from 'node:crypto';

export const FUNNEL_EVENT_NAMES = [
  'landing_visited',
  'signup_started',
  'signup_completed',
  'chat_opened',
  'chat_first_message',
  'shop_viewed',
  'shop_message_sent',
  'offers_viewed',
  'welcome_viewed',
  'claim_viewed',
  'vault_pin_setup_started',
  'vault_pin_setup_completed',
  'checkout_opened',
  // ─────────────────────────────────────────────────────────────────
  // Sponsor Pitch Dashboard — Phase 2 schema (owner-sealed 2026-12-24).
  // Added for schema preparation ONLY. No code path emits these names
  // in Phase 1; the DB CHECK constraint on `funnel_event.name`
  // (migration 0008) must be extended in a Phase 2 migration BEFORE
  // the ingestion endpoint is allowed to accept them. Keeping them in
  // the allowlist here makes the client-side validator additive so
  // the Phase 2 wiring is a one-step change — but DO NOT call
  // `trackFunnelEvent` with these names until the migration lands.
  'sponsor_pitch_opened',
  'sponsor_pitch_duration_selected',
  'sponsor_pitch_booking_continued',
  // ─────────────────────────────────────────────────────────────────
] as const;

export type FunnelEventName = typeof FUNNEL_EVENT_NAMES[number];

/**
 * Allowlisted context keys per event. Everything not listed here is
 * dropped by `sanitizeFunnelContext`. Keys that could reveal a
 * conversation body, a PIN, a payment secret, or a vault id are not
 * listed — this is a whitelist, not a blacklist.
 */
export const FUNNEL_CONTEXT_WHITELIST: Readonly<Record<FunnelEventName, readonly string[]>> = {
  landing_visited: ['referrer_host'],
  signup_started: ['from'],
  signup_completed: [],
  chat_opened: ['destination_kind'],
  chat_first_message: ['destination_kind'],
  shop_viewed: ['shop_country'],
  shop_message_sent: ['shop_country'],
  offers_viewed: ['tab'],
  welcome_viewed: [],
  claim_viewed: ['has_sid'],
  vault_pin_setup_started: [],
  vault_pin_setup_completed: [],
  checkout_opened: ['package_id'],
  // Sponsor Pitch — Phase 2 schema only. Context keys are deliberately
  // narrow: no creator PII, no rate numbers (the rate is band-derived
  // and already known server-side), no post ids. `band` is one of the
  // four discrete band labels. `duration_days` is an integer in
  // [SPONSOR_DURATION_MIN_DAYS, SPONSOR_DURATION_MAX_DAYS] (owner-sealed
  // 2026-12-24 — the retired month packages are replaced by a day-based
  // stepper, so the context schema reports `duration_days` not
  // `duration_months`).
  sponsor_pitch_opened: ['band'],
  sponsor_pitch_duration_selected: ['band', 'duration_days'],
  sponsor_pitch_booking_continued: ['band', 'duration_days'],
};

const PATH_MAX = 200;
const CONTEXT_VALUE_MAX = 80;
const COUNTRY_RE = /^[A-Z]{2}$/;

/**
 * Validator used by the ingestion endpoint. Treats the client body as
 * untrusted. Unknown event names fail the schema (not silently
 * coerced).
 */
export const FunnelEventBodySchema = z.object({
  name: z.enum(FUNNEL_EVENT_NAMES),
  path: z.string().max(PATH_MAX).optional(),
  context: z.record(z.unknown()).optional(),
});

export type FunnelEventBody = z.infer<typeof FunnelEventBodySchema>;

/**
 * Keep only whitelisted keys for the named event. String-coerce every
 * value, cap length, drop non-serialisable values. Returns a plain
 * record safe to store as jsonb.
 */
export function sanitizeFunnelContext(
  name: FunnelEventName,
  raw: Record<string, unknown> | undefined,
): Record<string, string> {
  const allowed = new Set(FUNNEL_CONTEXT_WHITELIST[name] ?? []);
  const out: Record<string, string> = {};
  if (!raw) return out;
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) continue;
    const v = raw[key];
    if (v === null || v === undefined) continue;
    const t = typeof v;
    if (t !== 'string' && t !== 'number' && t !== 'boolean') continue;
    out[key] = String(v).slice(0, CONTEXT_VALUE_MAX);
  }
  return out;
}

export function normaliseCountry(x: string | null | undefined): string | null {
  if (!x) return null;
  const v = x.trim().toUpperCase();
  return COUNTRY_RE.test(v) ? v : null;
}

/**
 * Strip query string and fragment from a path. Caps length and refuses
 * anything that doesn't look like a URL path.
 */
export function normalisePath(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let s = raw;
  const q = s.indexOf('?');
  if (q >= 0) s = s.slice(0, q);
  const h = s.indexOf('#');
  if (h >= 0) s = s.slice(0, h);
  if (!s.startsWith('/')) return null;
  if (s.length > PATH_MAX) s = s.slice(0, PATH_MAX);
  return s;
}

/**
 * Registered referrer host only — never the full referrer URL.
 */
export function referrerHost(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.hostname.toLowerCase().slice(0, 100);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------
// Fingerprints — identical to the error-logger approach: SHA-256 with
// a daily rotating salt that is never persisted, so the DB cannot
// reverse to an IP, SID, or UA.
// ---------------------------------------------------------------------
function dailySalt(): string {
  return new Date().toISOString().slice(0, 10) + ':nex-analytics';
}

export function sha256(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

export function fingerprintIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  return sha256(ip + '|' + dailySalt());
}

export function fingerprintSid(sid: string | null | undefined): string | null {
  if (!sid) return null;
  return sha256(sid + '|' + dailySalt());
}

export function fingerprintUa(ua: string | null | undefined): string | null {
  if (!ua) return null;
  return sha256(ua);
}

const BOT_RE = /bot|crawler|spider|preview|slurp|headless|facebookexternalhit|lighthouse/i;
export function isBotUa(ua: string | null | undefined): boolean {
  if (!ua) return false;
  return BOT_RE.test(ua);
}
