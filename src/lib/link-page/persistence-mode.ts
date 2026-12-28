/**
 * NEX Link Page — persistence mode selector.
 *
 * Owner directive 2026-12-28: "Complete Supabase persistence [...] with no
 * silent fallback to memory in production." This module is the single
 * place that resolves which backing store the Link Page uses, and the
 * single place that FAILS LOUDLY when a production boot would otherwise
 * silently default to the JSON sidecar.
 *
 * Modes:
 *   'memory'   — in-process Map + data/link-pages.json sidecar (current).
 *                Safe only for dev / preview / ephemeral deploys.
 *   'supabase' — reads/writes link_pages / link_page_entries /
 *                link_page_events on the canonical NX Supabase project
 *                (`yhjbhovxzjpfsdktqenb`, per CLAUDE.md §8). Migration
 *                0012 defines the schema; it is AUTHORED but NOT APPLIED
 *                until the owner clears the gate.
 *
 * Env:
 *   NX_LINK_PAGE_ADAPTER        'memory' | 'supabase'   default: 'memory'
 *   NODE_ENV                    production triggers the guard
 *   NX_ALLOW_MEMORY_IN_PROD     '1' to explicitly opt out of the guard
 *                               (for ephemeral smoke-test deploys only —
 *                               never for real traffic)
 *
 * Deny-fail by design: when Mode === 'supabase' but the adapter isn't
 * wired yet, `resolvePersistenceMode` still RETURNS 'supabase'. The
 * callsite throws when it tries to use the stub. Boot must not succeed
 * silently on a half-wired config.
 */

export type LinkPagePersistenceMode = 'memory' | 'supabase';

const MEMORY_ALLOWED_IN_PROD_ENV = 'NX_ALLOW_MEMORY_IN_PROD';
const ADAPTER_ENV = 'NX_LINK_PAGE_ADAPTER';

export interface PersistenceModeResolution {
  mode: LinkPagePersistenceMode;
  /** Non-null when the caller should refuse to boot. */
  bootError: string | null;
}

/**
 * Pure resolution — takes the full env record so callers (and tests) can
 * pass a synthesised env without touching `process.env`.
 */
export function resolvePersistenceModeFromEnv(
  env: Record<string, string | undefined>,
): PersistenceModeResolution {
  const raw = env[ADAPTER_ENV]?.trim().toLowerCase();
  const mode: LinkPagePersistenceMode =
    raw === 'supabase' ? 'supabase' : 'memory';

  const isProd = env.NODE_ENV === 'production';
  const memoryEscape = env[MEMORY_ALLOWED_IN_PROD_ENV] === '1';

  if (mode === 'memory' && isProd && !memoryEscape) {
    return {
      mode,
      bootError:
        'link_page_persistence_misconfigured: ' +
        `NODE_ENV=production forbids the memory adapter. Set ` +
        `${ADAPTER_ENV}=supabase (preferred) or set ` +
        `${MEMORY_ALLOWED_IN_PROD_ENV}=1 to opt out for an ephemeral ` +
        'smoke-test deploy.',
    };
  }

  return { mode, bootError: null };
}

/** Read from process.env. Call at boot; throws if misconfigured. */
export function resolvePersistenceMode(): LinkPagePersistenceMode {
  const r = resolvePersistenceModeFromEnv(process.env);
  if (r.bootError) throw new Error(r.bootError);
  return r.mode;
}
