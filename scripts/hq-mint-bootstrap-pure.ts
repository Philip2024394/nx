/**
 * Pure helpers for scripts/hq-mint-bootstrap.ts.
 *
 * Extracted so the fail-closed arg-validation and file-mode output can
 * be unit-tested by node --test WITHOUT touching Supabase, the network,
 * or the filesystem (file-write helper is testable with a temp dir).
 *
 * Owner 2026-12-22 V10 final hardening:
 *   • `--out <path>` is REQUIRED for production.
 *   • Legacy plaintext stdout is NEVER the default — it must be opted in
 *     via the explicitly ugly flag `--allow-insecure-stdout`.
 *   • If neither is supplied, parseArgs / validateOutputMode throws
 *     BEFORE any database write. The failure is a thrown exception so
 *     unit tests can observe it cleanly.
 *
 * Security invariants preserved (unchanged from before):
 *   • 256-bit entropy, SHA-256 at rest, nex_id + email_hash binding.
 *   • Single-use + expiring are enforced at the DB/redeem layer, not
 *     here — this module only decides WHERE the plaintext is delivered.
 */
import { writeFileSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';

export type OutputMode =
  | { kind: 'file'; absolutePath: string }
  | { kind: 'insecure-stdout' };

export interface ParsedArgs {
  nexId: string;
  email: string;
  ttlMs: number;
  mode: OutputMode;
}

export class ArgError extends Error {
  readonly exitCode: number;
  constructor(message: string, exitCode = 2) {
    super(message);
    this.name = 'ArgError';
    this.exitCode = exitCode;
  }
}

/**
 * Parse argv into a fully-validated ParsedArgs. Throws ArgError on any
 * missing or invalid combination — including the NEW fail-closed rule
 * that one of `--out <path>` or `--allow-insecure-stdout` MUST be
 * supplied. No side effects. No DB. No filesystem.
 */
export function parseArgs(argv: string[]): ParsedArgs {
  let nexId: string | undefined;
  let email: string | undefined;
  let ttlMins = 10;
  let outPath: string | null = null;
  let allowInsecureStdout = false;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--nex-id') nexId = argv[++i];
    else if (a === '--email') email = argv[++i];
    else if (a === '--ttl-mins') ttlMins = Number(argv[++i]);
    else if (a === '--out') outPath = argv[++i] ?? null;
    else if (a === '--allow-insecure-stdout') allowInsecureStdout = true;
  }

  if (!nexId || !email) {
    throw new ArgError(
      'usage: hq-mint-bootstrap --nex-id <uuid> --email <address> ' +
        '[--ttl-mins 10] (--out <path> | --allow-insecure-stdout)',
    );
  }
  if (!Number.isFinite(ttlMins) || ttlMins <= 0 || ttlMins > 60) {
    throw new ArgError('--ttl-mins must be between 1 and 60');
  }
  const trimmedOut = outPath && outPath.trim().length > 0 ? outPath : null;
  if (trimmedOut && allowInsecureStdout) {
    throw new ArgError(
      '--out and --allow-insecure-stdout are mutually exclusive.',
    );
  }
  if (!trimmedOut && !allowInsecureStdout) {
    // Fail-closed — the whole point of V10 hardening. Must happen
    // BEFORE any database work; main() enforces this by calling
    // parseArgs before constructing the Supabase client.
    throw new ArgError(
      'An output mode is required.\n' +
        '  Supply --out <path> to write the plaintext token to a 0600 file ' +
        '(RECOMMENDED for production),\n' +
        '  OR --allow-insecure-stdout to print it to the terminal ' +
        '(DEVELOPMENT / LOCAL REVIEW ONLY — plaintext will appear in your ' +
        'shell history and may be captured by terminal-recording tools).',
    );
  }
  const normalisedEmail = email.trim().toLowerCase();
  if (!normalisedEmail.includes('@')) {
    throw new ArgError('--email does not look like an email address.');
  }

  const mode: OutputMode = trimmedOut
    ? { kind: 'file', absolutePath: resolvePath(trimmedOut) }
    : { kind: 'insecure-stdout' };

  return {
    nexId,
    email: normalisedEmail,
    ttlMs: ttlMins * 60_000,
    mode,
  };
}

/**
 * Write the plaintext token to an exclusive 0600 file. Refuses to
 * overwrite an existing file (O_EXCL via `flag: 'wx'`). Throws on
 * any failure — the caller should NOT fall back to stdout, as that
 * would defeat the security model.
 */
export function writePlaintextToFile(absolutePath: string, plaintext: string): void {
  writeFileSync(absolutePath, plaintext + '\n', { mode: 0o600, flag: 'wx' });
}

/**
 * Build the metadata-only stdout banner for file mode. The plaintext
 * is INTENTIONALLY not an input to this function — a type-level
 * guarantee that no caller can accidentally include it.
 */
export function buildFileModeBanner(input: {
  absolutePath: string;
  email: string;
  nexId: string;
  expiresAtIso: string;
  recordId: string;
}): string {
  const lines = [
    '',
    '  ============================================================',
    '  NEX HQ bootstrap token minted — plaintext written to file.',
    '  ============================================================',
    `  token file: ${input.absolutePath}  (mode 0600)`,
    `  bound to:   ${input.email}`,
    `  nex id:     ${input.nexId}`,
    `  expires:    ${input.expiresAtIso}`,
    `  record id:  ${input.recordId}`,
    '  ============================================================',
    '  Operator steps:',
    '    1. Read the token from the file above.',
    '    2. Redeem it while signed in to NEX:',
    '         POST /api/hq/bootstrap/redeem   { "token": "..." }',
    '    3. Shred the file after redemption.',
    '  ============================================================',
    '',
  ];
  return lines.join('\n');
}
