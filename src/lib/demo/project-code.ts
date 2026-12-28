/**
 * NEX Hire project code generator (owner directive 2026-12-26).
 *
 * Every accepted Hire project gets a unique, permanent reference code
 * in the format `NX-XXXX-XXXX`. The code is the customer's reference
 * for the chat record, for support contact, and for submitting a
 * verified review.
 *
 * STAGE A — DEMO ONLY:
 *   This generator runs on the client and draws from `crypto.getRandom
 *   Values` when available. Uniqueness is NOT enforced here; it is a
 *   demo-only code. Stage B replaces this with a server-side INSERT
 *   that collides against a UNIQUE(project_code) constraint on the
 *   projects table. Do NOT quote the client-side code to anyone as a
 *   real NEX reference.
 *
 * Alphabet: upper-case letters + digits with the visually ambiguous
 * characters removed — no `I`, `O`, `0`, `1` — so a customer typing
 * the code into the review form cannot confuse `0` with `O` or `1`
 * with `I`.
 */

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_PREFIX = 'NX';
const SEGMENT_LENGTH = 4;
const SEGMENT_COUNT = 2;

/** Generate a demo project code — `NX-XXXX-XXXX`. */
export function makeDemoProjectCode(): string {
  const segments: string[] = [];
  for (let s = 0; s < SEGMENT_COUNT; s++) {
    let seg = '';
    for (let i = 0; i < SEGMENT_LENGTH; i++) {
      seg += CODE_ALPHABET[randomIndex(CODE_ALPHABET.length)];
    }
    segments.push(seg);
  }
  return `${CODE_PREFIX}-${segments.join('-')}`;
}

/**
 * Normalise user-typed project codes before validation: trims
 * whitespace, upper-cases, and strips spaces inserted between the
 * segments. Preserves the dashes.
 */
export function normaliseProjectCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Syntactic check for the `NX-XXXX-XXXX` shape. Does NOT verify the
 * code exists — that is a lookup against the descriptor store at the
 * demo stage and against the projects table in Stage B.
 */
export function isProjectCodeShape(code: string): boolean {
  const re = new RegExp(
    `^${CODE_PREFIX}-[${CODE_ALPHABET}]{${SEGMENT_LENGTH}}-[${CODE_ALPHABET}]{${SEGMENT_LENGTH}}$`,
  );
  return re.test(code);
}

function randomIndex(mod: number): number {
  if (
    typeof globalThis !== 'undefined' &&
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return buf[0]! % mod;
  }
  return Math.floor(Math.random() * mod);
}
