/**
 * NEX HQ Managed Accounts — seed boot gate (owner-sealed 2026-12-28).
 *
 * Replaces the earlier UNGATED boot-time call to `applyHqSeed()` inside
 * `src/lib/data/store.ts`. The gate is:
 *
 *   ┌───────────────┬──────────────────────┬────────────────────────┐
 *   │ NODE_ENV      │ NEX_DEPLOYMENT_ENV   │ NEX_HQ_SEED_OPT_IN     │
 *   ├───────────────┼──────────────────────┼────────────────────────┤
 *   │ development   │ (unset or dev/stag.) │ unset → ALLOW (dev     │
 *   │               │                      │   convenience, retains │
 *   │               │                      │   prior behaviour)     │
 *   │ development   │ anything             │ 'false' → DENY         │
 *   │               │                      │   (dev opt-out)        │
 *   │ test          │ (any)                │ unset → DENY           │
 *   │               │                      │   (test-default-blocked│
 *   │               │                      │    per owner directive)│
 *   │ test          │ (any)                │ 'true' → ALLOW         │
 *   │ production    │ 'staging'            │ 'true' → ALLOW         │
 *   │               │                      │   (the ONLY path that  │
 *   │               │                      │    authorises a prod   │
 *   │               │                      │    NODE_ENV runtime to │
 *   │               │                      │    seed)               │
 *   │ production    │ anything else        │ anything → DENY        │
 *   │               │                      │   (fail closed —       │
 *   │               │                      │    includes 'prod' and │
 *   │               │                      │    missing identity)   │
 *   │ production    │ 'staging'            │ unset → DENY           │
 *   └───────────────┴──────────────────────┴────────────────────────┘
 *
 * Why these three env vars, specifically:
 *   NODE_ENV             — the only standard signal a Next build respects.
 *                          Set to 'production' in any `next build` output,
 *                          including Cloudflare Pages previews.
 *   NEX_DEPLOYMENT_ENV   — explicit deployment identity the OPERATOR must
 *                          set at the Pages project level. Owner-mandated
 *                          2026-12-28: a NODE_ENV='production' runtime
 *                          cannot seed on NEX_HQ_SEED_OPT_IN alone — the
 *                          operator must additionally declare which
 *                          environment this is. Accepted values:
 *                            'development' | 'test' | 'staging' | 'production'
 *   NEX_HQ_SEED_OPT_IN   — explicit per-deploy switch. Must be 'true' to
 *                          allow a seed outside of raw development.
 *
 * Fail-closed: any unexpected / missing / contradictory combination
 * returns `{ allow: false, reason }`. The caller MUST NOT seed when
 * `allow === false`.
 *
 * This module is pure: it takes the env record as an argument, never
 * reads `process.env` directly. The entry point for runtime callers is
 * `isHqSeedBootAllowed()`, which does the one `process.env` read.
 *
 * Tests live in `./seed-gate.test.ts`. Add new test rows as combinations
 * emerge; never mutate `process.env` from a test.
 */

export type HqSeedBootDecision = {
  allow: boolean;
  /** Short machine-readable tag identifying the decision class. */
  code: HqSeedBootCode;
  /** Human-readable explanation, safe to log at boot. Never contains secrets. */
  reason: string;
};

export type HqSeedBootCode =
  | 'dev_implicit_allow'
  | 'dev_opt_out'
  | 'test_default_blocked'
  | 'test_opt_in'
  | 'prod_missing_deployment_identity'
  | 'prod_missing_opt_in'
  | 'prod_unauthorised_deployment_identity'
  | 'prod_staging_opt_in'
  | 'contradictory_opt_in_value';

const ALLOWED_DEPLOYMENT_ENVS = new Set([
  'development',
  'test',
  'staging',
  'production',
]);

/**
 * Pure resolver. Decides whether the HQ Managed Accounts seed may run on
 * boot given the supplied environment record. No side effects.
 */
export function resolveHqSeedBootFromEnv(
  env: Record<string, string | undefined>,
): HqSeedBootDecision {
  const nodeEnv = env.NODE_ENV;
  const deploymentEnvRaw = env.NEX_DEPLOYMENT_ENV?.trim().toLowerCase();
  const optInRaw = env.NEX_HQ_SEED_OPT_IN?.trim().toLowerCase();

  // Validate opt-in value if present at all — "truthy-looking" junk must
  // not accidentally gate past the check.
  const optIn =
    optInRaw === undefined ? undefined : optInRaw === 'true' ? true : false;
  if (optInRaw !== undefined && optInRaw !== 'true' && optInRaw !== 'false') {
    return {
      allow: false,
      code: 'contradictory_opt_in_value',
      reason:
        `NEX_HQ_SEED_OPT_IN must be exactly 'true' or 'false' when set — ` +
        `got '${optInRaw}'. Refusing to seed.`,
    };
  }

  // Validate deployment identity shape if present.
  if (
    deploymentEnvRaw !== undefined &&
    !ALLOWED_DEPLOYMENT_ENVS.has(deploymentEnvRaw)
  ) {
    return {
      allow: false,
      code: 'prod_unauthorised_deployment_identity',
      reason:
        `NEX_DEPLOYMENT_ENV='${deploymentEnvRaw}' is not one of ` +
        `development/test/staging/production. Refusing to seed.`,
    };
  }

  // Production NODE_ENV: the strictest branch. Both env vars MUST be set,
  // deployment identity MUST be exactly 'staging', opt-in MUST be true.
  if (nodeEnv === 'production') {
    if (deploymentEnvRaw === undefined) {
      return {
        allow: false,
        code: 'prod_missing_deployment_identity',
        reason:
          'NODE_ENV=production requires NEX_DEPLOYMENT_ENV to be set ' +
          "explicitly. Refusing to seed (owner directive 2026-12-28).",
      };
    }
    if (deploymentEnvRaw !== 'staging') {
      return {
        allow: false,
        code: 'prod_unauthorised_deployment_identity',
        reason:
          `NODE_ENV=production + NEX_DEPLOYMENT_ENV='${deploymentEnvRaw}' ` +
          'is not authorised for seeding. Only staging-identified ' +
          'production builds may seed; canonical production never seeds.',
      };
    }
    if (optIn !== true) {
      return {
        allow: false,
        code: 'prod_missing_opt_in',
        reason:
          'NODE_ENV=production + NEX_DEPLOYMENT_ENV=staging still ' +
          'requires NEX_HQ_SEED_OPT_IN=true. Refusing to seed.',
      };
    }
    return {
      allow: true,
      code: 'prod_staging_opt_in',
      reason:
        'NODE_ENV=production + NEX_DEPLOYMENT_ENV=staging + ' +
        'NEX_HQ_SEED_OPT_IN=true: staging-deployment seed authorised.',
    };
  }

  // Test NODE_ENV: default blocked; opt-in required.
  if (nodeEnv === 'test') {
    if (optIn === true) {
      return {
        allow: true,
        code: 'test_opt_in',
        reason:
          'NODE_ENV=test + NEX_HQ_SEED_OPT_IN=true: explicit test-run ' +
          'seed authorised.',
      };
    }
    return {
      allow: false,
      code: 'test_default_blocked',
      reason:
        'NODE_ENV=test defaults to seed BLOCKED. Set ' +
        'NEX_HQ_SEED_OPT_IN=true in tests that need the 20 managed ' +
        'accounts; leave unset in tests that need a clean store.',
    };
  }

  // Development (or undefined NODE_ENV — treat as development).
  // Retain the pre-gate behaviour: seed runs on `pnpm dev` without any
  // explicit env. Developer may opt OUT with NEX_HQ_SEED_OPT_IN=false.
  if (optIn === false) {
    return {
      allow: false,
      code: 'dev_opt_out',
      reason:
        'NEX_HQ_SEED_OPT_IN=false: developer-requested seed skip in ' +
        'development.',
    };
  }
  return {
    allow: true,
    code: 'dev_implicit_allow',
    reason:
      `NODE_ENV='${nodeEnv ?? '(unset)'}' (treated as development): ` +
      'seed allowed by default. Set NEX_HQ_SEED_OPT_IN=false to skip.',
  };
}

/** Runtime entry point. Reads `process.env` once. */
export function isHqSeedBootAllowed(): HqSeedBootDecision {
  return resolveHqSeedBootFromEnv(process.env);
}
