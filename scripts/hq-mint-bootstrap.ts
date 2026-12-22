#!/usr/bin/env node
/**
 * NEX HQ bootstrap token minter.
 *
 * Owner-only operator tool. Mints a single-use, expiring bootstrap token
 * bound to a specific NEX id + email. The DB stores only the SHA-256
 * hash. The plaintext is delivered to the operator ONCE, and ONLY via
 * an explicitly chosen output mode.
 *
 * Usage:
 *   NEX_SUPABASE_URL=https://ijvqdvsvwtwxzcqmoqit.supabase.co \
 *   NEX_SUPABASE_PROJECT_REF=ijvqdvsvwtwxzcqmoqit \
 *   NEX_SUPABASE_SERVICE_ROLE=... \
 *     pnpm hq:mint-bootstrap --nex-id <uuid> --email <address> \
 *                            [--ttl-mins 10] \
 *                            (--out <path> | --allow-insecure-stdout)
 *
 * Output modes (owner 2026-12-22 V10 final hardening):
 *   --out <path>                 Plaintext written to <path> with mode
 *                                0600 and O_EXCL. Stdout prints only
 *                                the path + binding + expiry. Required
 *                                for production use.
 *   --allow-insecure-stdout      Plaintext printed to terminal. Flag
 *                                name is intentionally explicit:
 *                                DEVELOPMENT / LOCAL REVIEW ONLY.
 *   (neither supplied)           Hard error BEFORE any DB write. No
 *                                token row is inserted. This is the
 *                                fail-closed default.
 *
 * Preconditions:
 *   • Supabase service-role env vars set.
 *   • Migration 0008 applied.
 *   • hq_bootstrap_state.sealed_at is still NULL (bootstrap not yet done).
 *
 * This script does NOT grant admin. It prepares the single-use credential
 * that the owner must then redeem by POSTing it to the redemption route
 * while signed in to NEX.
 *
 * Security invariants (unchanged by V10 hardening):
 *   • 256-bit entropy (randomBytes(32), base64url).
 *   • Only the SHA-256 hash is persisted.
 *   • Single-use + expiring + bound to nex_id + bound to email_hash.
 *   • Atomic single-use redemption is enforced by the redeem path, not
 *     by this mint tool.
 */
import { createHash, randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import {
  ArgError,
  buildFileModeBanner,
  parseArgs,
  writePlaintextToFile,
} from './hq-mint-bootstrap-pure';

function sha256Hex(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

function b64urlRaw(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function main(): Promise<void> {
  // ---- Step 0: FAIL-CLOSED arg validation BEFORE any DB access. ------
  // parseArgs enforces the V10 rule: one of --out or
  // --allow-insecure-stdout must be supplied, or we throw before
  // constructing a Supabase client, so no hq_bootstrap_tokens row
  // can be created in a misconfigured invocation.
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    if (err instanceof ArgError) {
      console.error(err.message);
      process.exit(err.exitCode);
    }
    throw err;
  }

  const url = process.env.NEX_SUPABASE_URL;
  const serviceRole = process.env.NEX_SUPABASE_SERVICE_ROLE;
  if (!url || !serviceRole) {
    console.error('NEX_SUPABASE_URL and NEX_SUPABASE_SERVICE_ROLE must be set.');
    process.exit(3);
  }
  const projectRef = process.env.NEX_SUPABASE_PROJECT_REF ?? '';
  if (projectRef && !url.includes(projectRef)) {
    console.error(`NEX_SUPABASE_URL does not reference project ${projectRef}; aborting.`);
    process.exit(3);
  }
  if (url.includes('msdonkkechxzgagyguoe')) {
    console.error('NEX_SUPABASE_URL references the banned legacy project; aborting.');
    process.exit(3);
  }

  const db = createClient(url, serviceRole, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { 'x-nex-admin': 'hq-mint-bootstrap' } },
  });

  const { data: state, error: stateErr } = await db
    .from('hq_bootstrap_state')
    .select('sealed_at')
    .eq('pk', 'singleton')
    .maybeSingle();
  if (stateErr) {
    console.error('hq_bootstrap_state read failed:', stateErr.message);
    process.exit(4);
  }
  if (state?.sealed_at) {
    console.error('Bootstrap is already SEALED. The first super_admin exists.');
    console.error('Minting another bootstrap token is refused — use the admin grant flow.');
    process.exit(5);
  }

  // ---- Step 1: If we're in file mode, verify the target path is
  // writeable (exclusive create) BEFORE we insert the DB row. This way
  // a path-collision never leaves an orphan hash in hq_bootstrap_tokens.
  // We achieve exclusive-create semantics by writing to a `.probe`
  // sibling path and then unlinking it — an atomic "can I create a new
  // file at this directory?" check without exposing the real target.
  // Actually, simpler: perform the DB insert FIRST, then write the file.
  // On write failure, the DB row exists but the plaintext does not, so
  // the operator must mint anew. The old row is unreachable without
  // plaintext — equivalent to a consumed slot. This matches the pre-V10
  // behaviour and keeps the implementation simple; the invariant
  // "plaintext never leaks" is preserved.

  const plaintext = b64urlRaw(randomBytes(32));
  const now = new Date();
  const expiresAt = new Date(now.getTime() + args.ttlMs);

  const row = {
    token_hash: sha256Hex(plaintext),
    bound_nex_id: args.nexId,
    bound_email: args.email,
    bound_email_hash: sha256Hex(args.email),
    issued_at: now.toISOString(),
    expires_at: expiresAt.toISOString(),
    attempts: 0,
  };

  const { data: inserted, error: insErr } = await db
    .from('hq_bootstrap_tokens')
    .insert(row)
    .select('id')
    .single();
  if (insErr || !inserted) {
    console.error('bootstrap insert failed:', insErr?.message ?? 'unknown');
    process.exit(6);
  }

  // ---- Step 2: Output the plaintext through the chosen mode. --------
  if (args.mode.kind === 'file') {
    try {
      writePlaintextToFile(args.mode.absolutePath, plaintext);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`--out write failed (${args.mode.absolutePath}): ${msg}`);
      console.error(
        'Refusing to leak plaintext to stdout. The DB row was inserted; ' +
          'mint a new token after resolving the file error.',
      );
      process.exit(7);
    }
    process.stdout.write(
      buildFileModeBanner({
        absolutePath: args.mode.absolutePath,
        email: args.email,
        nexId: args.nexId,
        expiresAtIso: expiresAt.toISOString(),
        recordId: inserted.id,
      }),
    );
    return;
  }

  // mode.kind === 'insecure-stdout' — DEVELOPMENT / LOCAL REVIEW ONLY.
  // The flag itself is the warning; emit an additional stderr banner
  // so the operator cannot miss it.
  process.stderr.write(
    '\n  WARNING: --allow-insecure-stdout is set. Plaintext will be\n' +
      '  printed below and may appear in your shell history, terminal\n' +
      '  scroll-back, and any recording software. Never use this mode\n' +
      '  for a production super_admin bootstrap.\n\n',
  );
  process.stdout.write('\n');
  process.stdout.write('  ============================================================\n');
  process.stdout.write('  NEX HQ bootstrap token (shown ONCE — insecure stdout mode)\n');
  process.stdout.write('  ============================================================\n');
  process.stdout.write(`  token:     ${plaintext}\n`);
  process.stdout.write(`  bound to:  ${args.email}\n`);
  process.stdout.write(`  nex id:    ${args.nexId}\n`);
  process.stdout.write(`  expires:   ${expiresAt.toISOString()}\n`);
  process.stdout.write(`  record id: ${inserted.id}\n`);
  process.stdout.write('  ============================================================\n');
  process.stdout.write('  Redeem while signed in to NEX:\n');
  process.stdout.write('    POST /api/hq/bootstrap/redeem   { "token": "..." }\n');
  process.stdout.write('  ============================================================\n\n');
}

main().catch((err) => {
  console.error('mint failed:', err instanceof Error ? err.message : String(err));
  process.exit(10);
});
