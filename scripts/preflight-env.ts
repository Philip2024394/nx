/**
 * NEX preflight env check — runs before `next build` / deployment.
 *
 * Validates that the environment has the variables NEX needs for the
 * current launch stage and that none of them hold values that would
 * silently degrade safety (e.g. a live-mode Stripe key when the
 * `NEX_ALLOW_STRIPE_LIVE` gate is off, or a Supabase URL pointing at
 * the banned legacy project `msdonkkechxzgagyguoe`).
 *
 * Exit code 0 = pass, 1 = fail (with reasons on stderr).
 *
 * This is deliberately a pure Node script with no app imports — it runs
 * before `next build` so importing app modules would pull in
 * `server-only` and `next/*` pieces that aren't ready yet.
 */

type Severity = 'required' | 'warn';

interface Rule {
  name: string;
  severity: Severity;
  reason: string;
  check: (env: NodeJS.ProcessEnv) => string | null; // returns error message or null
}

// Banned Supabase project refs for NX.
//   `msdonkkechxzgagyguoe` — superseded sandbox, permanently blacklisted.
//   `ijvqdvsvwtwxzcqmoqit` — SEALED PRODUCTION of the canonical nexapp
//     repository (`C:/Users/Victus/nexapp`). NX writes against it would
//     breach the nexapp § 8.a seal. NX must NEVER bind to it. See
//     `D:/nx/CLAUDE.md` § 8 for the 2026-12-26 resolution audit.
const BANNED_SUPABASE_REFS = [
  'msdonkkechxzgagyguoe',
  'ijvqdvsvwtwxzcqmoqit',
];
// Canonical NX Supabase project ref. Owner-sealed 2026-12-26 per
// `D:/nx/CLAUDE.md` § 8. All other refs — including the nexapp
// production ref above — must be rejected by this preflight.
const CANONICAL_SUPABASE_REF = 'yhjbhovxzjpfsdktqenb';

export const RULES: Rule[] = [
  {
    name: 'NEX_SESSION_SECRET',
    severity: 'required',
    reason: 'HMAC-signs the visitor session cookie. Launching without it leaves sessions unsigned.',
    check: (env) => {
      const v = env.NEX_SESSION_SECRET ?? '';
      if (!v) return 'missing';
      if (v.length < 32) return 'too_short (need >=32 chars)';
      if (v === 'replace_me_with_32_bytes_hex') return 'placeholder_value';
      return null;
    },
  },
  {
    name: 'NEX_PUBLIC_BASE_URL',
    severity: 'required',
    reason: 'Canonical share-link origin. Checkout success/cancel URLs are derived from the request origin at runtime but canonical links need this to be set.',
    check: (env) => {
      const v = env.NEX_PUBLIC_BASE_URL ?? '';
      if (!v) return 'missing';
      if (!/^https?:\/\//.test(v)) return 'invalid_url';
      return null;
    },
  },
  {
    name: 'NEX_SUPABASE_URL',
    severity: 'required',
    reason: 'Points NEX at the authoritative Postgres/Storage project.',
    check: (env) => {
      const v = env.NEX_SUPABASE_URL ?? '';
      if (!v) return 'missing';
      for (const banned of BANNED_SUPABASE_REFS) {
        if (v.includes(banned)) return `banned_legacy_project (${banned})`;
      }
      if (!v.includes(CANONICAL_SUPABASE_REF)) {
        return `expected canonical project ${CANONICAL_SUPABASE_REF}`;
      }
      return null;
    },
  },
  {
    name: 'NEX_SUPABASE_PROJECT_REF',
    severity: 'required',
    reason: 'Loader cross-checks this against the URL.',
    check: (env) => {
      const v = env.NEX_SUPABASE_PROJECT_REF ?? '';
      if (!v) return 'missing';
      if (BANNED_SUPABASE_REFS.includes(v)) return 'banned_legacy_project';
      if (v !== CANONICAL_SUPABASE_REF) return `expected ${CANONICAL_SUPABASE_REF}`;
      return null;
    },
  },
  {
    name: 'NEX_SUPABASE_ANON_KEY',
    severity: 'required',
    reason: 'Browser-side Supabase client needs the anon key for signed-URL retrieval and RLS reads.',
    check: (env) => (env.NEX_SUPABASE_ANON_KEY ? null : 'missing'),
  },
  {
    name: 'NEX_SUPABASE_SERVICE_ROLE',
    severity: 'required',
    reason: 'Server-only admin client. All webhook billing writes and Vault uploads need it.',
    check: (env) => {
      const v = env.NEX_SUPABASE_SERVICE_ROLE ?? '';
      if (!v) return 'missing';
      if (v === env.NEX_SUPABASE_ANON_KEY) return 'service_role_equals_anon_key';
      return null;
    },
  },
  {
    name: 'NEX_VAULT_PIN_PEPPER',
    severity: 'required',
    reason: 'High-entropy pepper for Vault PIN PBKDF2. Rotating invalidates all enrolled PINs.',
    check: (env) => {
      const v = env.NEX_VAULT_PIN_PEPPER ?? '';
      if (!v) return 'missing';
      if (v.length < 32) return 'too_short (need >=32 chars)';
      return null;
    },
  },
  {
    name: 'NEX_STRIPE_SECRET_KEY',
    severity: 'required',
    reason: 'Needed to mint checkout + portal sessions.',
    check: (env) => {
      const v = env.NEX_STRIPE_SECRET_KEY ?? '';
      if (!v) return 'missing';
      if (!/^sk_(test|live)_/.test(v)) return 'invalid_prefix';
      const liveOk = env.NEX_ALLOW_STRIPE_LIVE === '1';
      if (v.startsWith('sk_live_') && !liveOk) {
        return 'live_key_without_NEX_ALLOW_STRIPE_LIVE=1';
      }
      return null;
    },
  },
  {
    name: 'NEX_STRIPE_WEBHOOK_SECRET',
    severity: 'required',
    reason: 'Signature-verifies incoming Stripe webhook events; missing it means webhooks are rejected.',
    check: (env) => {
      const v = env.NEX_STRIPE_WEBHOOK_SECRET ?? '';
      if (!v) return 'missing';
      if (!v.startsWith('whsec_')) return 'invalid_prefix';
      return null;
    },
  },
  {
    name: 'NEX_ALLOW_STRIPE_LIVE',
    severity: 'warn',
    reason: 'Explicit gate for live-mode Stripe keys. Must be "0" unless owner has authorised live.',
    check: (env) => {
      const v = env.NEX_ALLOW_STRIPE_LIVE ?? '';
      if (v === '1') return 'LIVE_MODE_ENABLED (requires owner authorisation; keep "0" pre-launch)';
      return null;
    },
  },
];

export interface PreflightResult {
  ok: boolean;
  failures: Array<{ name: string; reason: string; detail: string; severity: Severity }>;
}

export function runPreflight(env: NodeJS.ProcessEnv = process.env): PreflightResult {
  const failures: PreflightResult['failures'] = [];
  for (const rule of RULES) {
    const detail = rule.check(env);
    if (detail) {
      failures.push({ name: rule.name, reason: rule.reason, detail, severity: rule.severity });
    }
  }
  const ok = !failures.some((f) => f.severity === 'required');
  return { ok, failures };
}

function main(): void {
  const { ok, failures } = runPreflight();
  if (failures.length === 0) {
    console.log('[preflight-env] OK — all required variables present and valid.');
    return;
  }
  console.error('[preflight-env] FAILURES:');
  for (const f of failures) {
    console.error(`  [${f.severity.toUpperCase()}] ${f.name}: ${f.detail}`);
    console.error(`    reason: ${f.reason}`);
  }
  if (!ok) {
    console.error('[preflight-env] Build/deploy BLOCKED. Fix the required items above.');
    process.exit(1);
  } else {
    console.error('[preflight-env] WARNINGS only — build/deploy allowed to continue.');
  }
}

// Only auto-run when invoked directly.
const isMain =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  typeof process.argv[1] === 'string' &&
  process.argv[1].endsWith('preflight-env.ts');
if (isMain) main();
