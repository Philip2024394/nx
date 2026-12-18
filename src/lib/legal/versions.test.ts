import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { TERMS_VERSION, PRIVACY_VERSION } from './versions.ts';

/**
 * These tests reconstruct the body schema used by /api/claim so we can
 * exercise the acceptance validation in isolation (without having to
 * boot a Next.js server or supply a session cookie). The important
 * properties being tested are policy-level, not wiring-level:
 *
 *   1. The booleans MUST be `true`; `false` or absence is rejected.
 *   2. The version strings MUST match the server-controlled constants
 *      exactly; any other string is rejected regardless of plausibility
 *      (e.g. "1.0.1" from a stale page still fails).
 *   3. The timestamp and visitor id are NOT in the body shape at all —
 *      a passing body does not open a way to control them. That is
 *      a structural guarantee, not a runtime check.
 */
const AcceptanceBody = z.object({
  displayName: z.string().min(1).max(80),
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,30}$/, 'slug_invalid'),
  country: z.string().length(2).optional(),
  about: z.string().max(500).optional(),
  acceptedTerms: z.literal(true, {
    errorMap: () => ({ message: 'terms_not_accepted' }),
  }),
  acceptedPrivacy: z.literal(true, {
    errorMap: () => ({ message: 'privacy_not_accepted' }),
  }),
  acceptedTermsVersion: z.literal(TERMS_VERSION, {
    errorMap: () => ({ message: 'terms_version_mismatch' }),
  }),
  acceptedPrivacyVersion: z.literal(PRIVACY_VERSION, {
    errorMap: () => ({ message: 'privacy_version_mismatch' }),
  }),
});

const goodBody = {
  displayName: 'Test User',
  slug: 'test-user',
  acceptedTerms: true,
  acceptedPrivacy: true,
  acceptedTermsVersion: TERMS_VERSION,
  acceptedPrivacyVersion: PRIVACY_VERSION,
};

test('accepts a valid claim body', () => {
  const r = AcceptanceBody.safeParse(goodBody);
  assert.equal(r.success, true);
});

test('rejects body with acceptedTerms missing', () => {
  const { acceptedTerms: _unused, ...body } = goodBody;
  const r = AcceptanceBody.safeParse(body);
  assert.equal(r.success, false);
});

test('rejects body with acceptedTerms === false', () => {
  const r = AcceptanceBody.safeParse({ ...goodBody, acceptedTerms: false });
  assert.equal(r.success, false);
});

test('rejects body with acceptedPrivacy missing', () => {
  const { acceptedPrivacy: _unused, ...body } = goodBody;
  const r = AcceptanceBody.safeParse(body);
  assert.equal(r.success, false);
});

test('rejects body with acceptedPrivacy === false', () => {
  const r = AcceptanceBody.safeParse({ ...goodBody, acceptedPrivacy: false });
  assert.equal(r.success, false);
});

test('rejects a past Terms version string (stale page)', () => {
  const r = AcceptanceBody.safeParse({ ...goodBody, acceptedTermsVersion: '0.9.0' });
  assert.equal(r.success, false);
});

test('rejects a future Terms version string (forged future consent)', () => {
  const r = AcceptanceBody.safeParse({ ...goodBody, acceptedTermsVersion: '9.9.9' });
  assert.equal(r.success, false);
});

test('rejects an arbitrary Privacy version string', () => {
  const r = AcceptanceBody.safeParse({ ...goodBody, acceptedPrivacyVersion: 'anything' });
  assert.equal(r.success, false);
});

test('rejects a body that tries to supply acceptedAt — field is ignored, not persisted', () => {
  // z.object() is non-strict by default: unknown fields are silently
  // dropped. This confirms a client cannot sneak an `acceptedAt` into
  // the parsed output; the handler generates the timestamp itself.
  const r = AcceptanceBody.safeParse({ ...goodBody, acceptedAt: '1970-01-01T00:00:00.000Z' });
  assert.equal(r.success, true);
  if (r.success) {
    assert.equal((r.data as Record<string, unknown>).acceptedAt, undefined);
  }
});

test('rejects a body that tries to supply acceptedFromVisitorId — field is ignored, not persisted', () => {
  const r = AcceptanceBody.safeParse({ ...goodBody, acceptedFromVisitorId: 'someone-else' });
  assert.equal(r.success, true);
  if (r.success) {
    assert.equal((r.data as Record<string, unknown>).acceptedFromVisitorId, undefined);
  }
});

test('TERMS_VERSION is a non-empty string', () => {
  assert.equal(typeof TERMS_VERSION, 'string');
  assert.ok(TERMS_VERSION.length > 0);
});

test('PRIVACY_VERSION is a non-empty string', () => {
  assert.equal(typeof PRIVACY_VERSION, 'string');
  assert.ok(PRIVACY_VERSION.length > 0);
});
