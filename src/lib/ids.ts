// Secure, non-sequential ID generators.
// Guest IDs are PUBLIC identifiers, not authentication credentials.
import { randomBytes, randomInt } from 'node:crypto';

/** Opaque internal id — never exposed in URLs. */
export function internalId(): string {
  return randomBytes(16).toString('hex');
}

/** Public guest id — NG-###### with 6 random digits (not sequential). */
export function guestPublicId(): string {
  // 6 digits chosen uniformly; collisions resolved at insert.
  const n = randomInt(100000, 1000000);
  return `NG-${n}`;
}

/** Public claimed id — NX-###### likewise non-sequential. */
export function claimedPublicId(): string {
  const n = randomInt(100000, 1000000);
  return `NX-${n}`;
}

/** Signed opaque session id for cookies. */
export function sessionId(): string {
  return randomBytes(24).toString('base64url');
}

/** Short id for resources (conversation / message / product). */
export function rid(): string {
  return randomBytes(12).toString('base64url');
}
