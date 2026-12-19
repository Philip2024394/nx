// src/lib/session/secret.ts
//
// Runtime-agnostic resolver for NEX_SESSION_SECRET.
// - Production: throws SessionSecretUnavailableError if unset, empty, or <32 chars.
// - Non-production: if unset/weak, generates a per-process ephemeral secret and
//   emits a one-time console warning. This keeps dev + tests working without
//   leaking a hard-coded fallback into production code paths.
// - Memoised at module scope so middleware (Edge) and session readers/writers
//   (Node) agree within one process.
//
// Edge vs Node: both runtimes evaluate this module once per process. We do not
// touch node:crypto or crypto.subtle here — only Web Crypto's getRandomValues,
// which is available in both runtimes.

const MIN_PROD_LENGTH = 32;

export class SessionSecretUnavailableError extends Error {
  constructor(reason: string) {
    super(`NEX session secret unavailable: ${reason}`);
    this.name = 'SessionSecretUnavailableError';
  }
}

let cached: string | null = null;
let devWarned = false;

function generateEphemeralDevSecret(): string {
  // 32 bytes of randomness, hex-encoded. Web Crypto is available in both
  // Edge and Node (>=18) global scope.
  const bytes = new Uint8Array(32);
  // eslint-disable-next-line no-undef
  (globalThis as unknown as { crypto: Crypto }).crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

export function getSessionSecret(): string {
  if (cached !== null) return cached;

  const raw = process.env.NEX_SESSION_SECRET;
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    if (!raw || raw.length === 0) {
      throw new SessionSecretUnavailableError('NEX_SESSION_SECRET is unset in production');
    }
    if (raw.length < MIN_PROD_LENGTH) {
      throw new SessionSecretUnavailableError(
        `NEX_SESSION_SECRET must be at least ${MIN_PROD_LENGTH} characters in production (got ${raw.length})`,
      );
    }
    cached = raw;
    return cached;
  }

  // Non-production.
  if (raw && raw.length > 0) {
    cached = raw;
    return cached;
  }

  if (!devWarned) {
    devWarned = true;
    // eslint-disable-next-line no-console
    console.warn(
      '[nex] NEX_SESSION_SECRET not set — using an ephemeral per-process dev secret. ' +
        'Set NEX_SESSION_SECRET in .env.local for stable sessions across restarts.',
    );
  }
  cached = generateEphemeralDevSecret();
  return cached;
}

// Test-only reset. Not exported from any index; direct import path only.
export function __resetSessionSecretForTests(): void {
  cached = null;
  devWarned = false;
}
