/**
 * One-time bootstrap token primitive.
 *
 * Captures v4 proposal §2.2 operator-bound bootstrap:
 *   - 256-bit entropy from `crypto.randomBytes(32)`.
 *   - Plaintext token shown exactly once at issue time.
 *   - Only SHA-256 hash stored.
 *   - Token row is bound at issue time to `boundNexId` + `boundEmail`.
 *   - Expiry, attempt lock, idempotent consumption.
 *
 * This module is pure (no DB). The caller is responsible for persisting
 * the issued record and later looking it up by hash. A reference
 * in-memory store is provided in `db/memory-adapter.ts` for tests.
 */
import { randomBytes, createHash } from 'node:crypto';

export interface BootstrapTokenRecord {
  id: string;
  tokenHash: string;         // sha256 of the plain token, hex
  boundNexId: string;
  boundEmail: string;        // raw email, lowercased + trimmed
  boundEmailHash: string;    // sha256 of the normalised email, hex
  issuedAt: string;
  expiresAt: string;
  consumedAt?: string;
  lockedAt?: string;
  attempts: number;
}

export interface IssueOptions {
  boundNexId: string;
  boundEmail: string;
  ttlMs?: number;            // default 10 minutes
  now?: Date;
  idGenerator?: () => string;
}

export interface IssuedToken {
  record: BootstrapTokenRecord;
  plaintext: string;         // base58 / base64url string shown once
}

const DEFAULT_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function sha256Hex(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

function normaliseEmail(e: string): string {
  return e.trim().toLowerCase();
}

function b64urlRaw(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function issue(opts: IssueOptions): IssuedToken {
  const email = normaliseEmail(opts.boundEmail);
  if (!email.includes('@')) throw new Error('bootstrap.issue: invalid email');
  if (!opts.boundNexId) throw new Error('bootstrap.issue: boundNexId required');

  const now = opts.now ?? new Date();
  const ttl = opts.ttlMs ?? DEFAULT_TTL_MS;
  const plaintext = b64urlRaw(randomBytes(32));
  const record: BootstrapTokenRecord = {
    id: opts.idGenerator?.() ?? b64urlRaw(randomBytes(12)),
    tokenHash: sha256Hex(plaintext),
    boundNexId: opts.boundNexId,
    boundEmail: email,
    boundEmailHash: sha256Hex(email),
    issuedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ttl).toISOString(),
    attempts: 0,
  };
  return { record, plaintext };
}

export type VerifyResult =
  | { ok: true; record: BootstrapTokenRecord }
  | { ok: false; reason: 'not_found' | 'expired' | 'consumed' | 'locked' };

/**
 * Verify a plaintext token against a persisted record. Caller supplies the
 * matching record (looked up by `sha256Hex(plaintext)`).
 *
 * This function does NOT mutate the record. Callers must persist the
 * attempt increment (on failure) or consumption (on success) separately
 * — typically in the same DB transaction as the grant.
 */
export function verify(
  plaintext: string,
  record: BootstrapTokenRecord | null | undefined,
  now: Date = new Date(),
): VerifyResult {
  if (!record) return { ok: false, reason: 'not_found' };
  if (record.consumedAt) return { ok: false, reason: 'consumed' };
  if (record.lockedAt) return { ok: false, reason: 'locked' };
  if (now.getTime() > Date.parse(record.expiresAt)) return { ok: false, reason: 'expired' };
  if (sha256Hex(plaintext) !== record.tokenHash) return { ok: false, reason: 'not_found' };
  return { ok: true, record };
}

/** Returns a new record with attempts incremented, locking at MAX_ATTEMPTS. */
export function registerFailedAttempt(record: BootstrapTokenRecord, now: Date = new Date()): BootstrapTokenRecord {
  const attempts = record.attempts + 1;
  const lockedAt = attempts >= MAX_ATTEMPTS ? now.toISOString() : record.lockedAt;
  return { ...record, attempts, lockedAt };
}

/** Returns a new record marked consumed. Caller must commit atomically with the grant. */
export function markConsumed(record: BootstrapTokenRecord, now: Date = new Date()): BootstrapTokenRecord {
  return { ...record, consumedAt: now.toISOString() };
}

export const BOOTSTRAP_CONSTANTS = { DEFAULT_TTL_MS, MAX_ATTEMPTS } as const;
