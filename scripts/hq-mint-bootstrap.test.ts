/**
 * Fail-closed argument validation + file-mode output tests.
 *
 * Owner 2026-12-22 V10 final hardening — proves:
 *   • parseArgs throws (BEFORE any DB access) when no output mode flag
 *     is supplied. The CLI wrapper calls parseArgs before constructing
 *     the Supabase client, so a thrown ArgError here = no token row.
 *   • parseArgs rejects mutually-exclusive flags, bad TTLs, bad emails,
 *     missing identity.
 *   • writePlaintextToFile refuses to overwrite an existing file
 *     (O_EXCL / flag: 'wx').
 *   • buildFileModeBanner CANNOT accept a plaintext — its typed input
 *     surface omits it — and its rendered string never contains any
 *     value that looks like a token.
 *
 * These tests do NOT touch Supabase, the network, or any production
 * resource. They import the pure module directly.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ArgError,
  buildFileModeBanner,
  parseArgs,
  writePlaintextToFile,
} from './hq-mint-bootstrap-pure.ts';

// ---------------------------------------------------------------------
// parseArgs — fail-closed rule
// ---------------------------------------------------------------------

test('parseArgs: fails closed when NO output flag is given', () => {
  assert.throws(
    () =>
      parseArgs(['--nex-id', 'u1', '--email', 'a@b.co']),
    (err: unknown) => {
      assert.ok(err instanceof ArgError, 'expected ArgError');
      assert.match(err.message, /output mode is required/i);
      return true;
    },
  );
});

test('parseArgs: fails closed when --out is given without a value', () => {
  assert.throws(
    () => parseArgs(['--nex-id', 'u1', '--email', 'a@b.co', '--out']),
    ArgError,
  );
});

test('parseArgs: fails closed when --out value is empty string', () => {
  assert.throws(
    () => parseArgs(['--nex-id', 'u1', '--email', 'a@b.co', '--out', '   ']),
    ArgError,
  );
});

test('parseArgs: accepts --out <path> → file mode with resolved absolute path', () => {
  const r = parseArgs([
    '--nex-id', 'u1',
    '--email', 'OWNER@Example.COM',
    '--out', './tok.txt',
  ]);
  assert.equal(r.mode.kind, 'file');
  if (r.mode.kind === 'file') {
    // path must be absolute (resolvePath of a relative input)
    assert.ok(
      r.mode.absolutePath.length > './tok.txt'.length,
      'path should have been resolved to absolute',
    );
  }
  // email normalisation preserved
  assert.equal(r.email, 'owner@example.com');
});

test('parseArgs: accepts --allow-insecure-stdout → insecure-stdout mode', () => {
  const r = parseArgs([
    '--nex-id', 'u1',
    '--email', 'a@b.co',
    '--allow-insecure-stdout',
  ]);
  assert.equal(r.mode.kind, 'insecure-stdout');
});

test('parseArgs: rejects both --out and --allow-insecure-stdout together', () => {
  assert.throws(
    () =>
      parseArgs([
        '--nex-id', 'u1',
        '--email', 'a@b.co',
        '--out', '/tmp/x',
        '--allow-insecure-stdout',
      ]),
    (err: unknown) => {
      assert.ok(err instanceof ArgError);
      assert.match(err.message, /mutually exclusive/i);
      return true;
    },
  );
});

test('parseArgs: rejects missing --nex-id', () => {
  assert.throws(
    () => parseArgs(['--email', 'a@b.co', '--allow-insecure-stdout']),
    ArgError,
  );
});

test('parseArgs: rejects missing --email', () => {
  assert.throws(
    () => parseArgs(['--nex-id', 'u1', '--allow-insecure-stdout']),
    ArgError,
  );
});

test('parseArgs: rejects malformed email', () => {
  assert.throws(
    () => parseArgs(['--nex-id', 'u1', '--email', 'noatsign', '--allow-insecure-stdout']),
    (err: unknown) => {
      assert.ok(err instanceof ArgError);
      assert.match(err.message, /email/i);
      return true;
    },
  );
});

test('parseArgs: rejects --ttl-mins out of range (0, >60, NaN)', () => {
  for (const bad of ['0', '-1', '61', 'abc']) {
    assert.throws(
      () =>
        parseArgs([
          '--nex-id', 'u1',
          '--email', 'a@b.co',
          '--ttl-mins', bad,
          '--allow-insecure-stdout',
        ]),
      ArgError,
      `ttl ${bad} should be rejected`,
    );
  }
});

test('parseArgs: default ttl is 10 minutes', () => {
  const r = parseArgs([
    '--nex-id', 'u1',
    '--email', 'a@b.co',
    '--allow-insecure-stdout',
  ]);
  assert.equal(r.ttlMs, 10 * 60_000);
});

// ---------------------------------------------------------------------
// writePlaintextToFile — exclusive create, 0600, no overwrite
// ---------------------------------------------------------------------

test('writePlaintextToFile: writes exact plaintext + trailing newline', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nx-mint-'));
  try {
    const path = join(dir, 'tok.txt');
    writePlaintextToFile(path, 'abc123');
    const read = readFileSync(path, 'utf8');
    assert.equal(read, 'abc123\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('writePlaintextToFile: refuses to overwrite an existing file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nx-mint-'));
  try {
    const path = join(dir, 'tok.txt');
    writeFileSync(path, 'pre-existing content');
    assert.throws(
      () => writePlaintextToFile(path, 'new-token'),
      (err: unknown) => {
        // Node surfaces O_EXCL collisions as EEXIST.
        assert.ok(err instanceof Error);
        assert.match(String(err), /EEXIST|exists/i);
        return true;
      },
    );
    // Pre-existing content must remain untouched.
    assert.equal(readFileSync(path, 'utf8'), 'pre-existing content');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('writePlaintextToFile: applies mode 0600 on POSIX (best-effort on Windows)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nx-mint-'));
  try {
    const path = join(dir, 'tok.txt');
    writePlaintextToFile(path, 'abc');
    const st = statSync(path);
    if (process.platform !== 'win32') {
      // POSIX: owner read+write, nothing for group/other.
      assert.equal(st.mode & 0o777, 0o600);
    } else {
      // On Windows the Node fs mode flag is advisory; we still assert
      // the file was created and non-empty. The ACL-based protection
      // is covered by the operator's user profile.
      assert.ok(st.size > 0);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------
// buildFileModeBanner — plaintext never appears
// ---------------------------------------------------------------------

test('buildFileModeBanner: output does NOT contain any token-shaped value', () => {
  // The input surface deliberately omits the plaintext; this is a
  // type-level guarantee the banner can never carry it. Reinforce at
  // runtime: render a banner for a known record and verify the output
  // does not contain any obvious plaintext candidate.
  const banner = buildFileModeBanner({
    absolutePath: '/tmp/test/token.secret',
    email: 'owner@example.com',
    nexId: 'nex-owner',
    expiresAtIso: '2026-12-22T00:00:00.000Z',
    recordId: 'rec-123',
  });
  // Spot-check: banner shows the path, binding, expiry, record id.
  assert.ok(banner.includes('/tmp/test/token.secret'));
  assert.ok(banner.includes('owner@example.com'));
  assert.ok(banner.includes('nex-owner'));
  assert.ok(banner.includes('rec-123'));
  // Base64url-shaped runs of >=32 chars would be a token; none allowed.
  assert.ok(
    !/[A-Za-z0-9_-]{32,}/.test(banner),
    'banner must not contain a token-shaped substring',
  );
});
