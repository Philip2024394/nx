/**
 * NEX ID registration queries for `/hq/registrations`.
 *
 * Reads `hq_audit_events` for the six `nex_id.*` actions emitted by
 * `src/lib/data/store.ts` identity transitions. The audit table is the
 * durable source of truth: it lives in Supabase, outlives the device-
 * local JSON store, and is append-only so account deletions never
 * erase the fact that an id existed.
 *
 * All helpers service-role bypass RLS; callers MUST have already passed
 * `requireAdminForPage` / `requireAdmin`.
 */
import 'server-only';
import { admin } from '../../server/supabase-admin';

export type NexIdLifecycleAction =
  | 'nex_id.created'
  | 'nex_id.claimed'
  | 'nex_id.reset'
  | 'nex_id.deleted'
  | 'nex_id.suspended'
  | 'nex_id.restored';

export const NEX_ID_ACTIONS: NexIdLifecycleAction[] = [
  'nex_id.created',
  'nex_id.claimed',
  'nex_id.reset',
  'nex_id.deleted',
  'nex_id.suspended',
  'nex_id.restored',
];

export interface RegistrationEvent {
  id: string;
  at: string;
  action: NexIdLifecycleAction;
  nex_id: string;
  details: Record<string, unknown>;
}

interface AuditRow {
  id: string;
  at: string;
  actor_nex_id: string | null;
  action: string;
  target_table: string;
  target_id: string;
  details: Record<string, unknown> | null;
}

function toRegEvent(row: AuditRow): RegistrationEvent {
  return {
    id: row.id,
    at: row.at,
    action: row.action as NexIdLifecycleAction,
    nex_id: row.target_id,
    details: row.details ?? {},
  };
}

/**
 * Return the most recent lifecycle events across all NEX IDs. The
 * limit bounds the page size; callers paginate with `before` (ISO
 * timestamp) for older slices.
 */
export async function listRecentRegistrations(opts: {
  limit?: number;
  before?: string;
  action?: NexIdLifecycleAction | 'all';
} = {}): Promise<RegistrationEvent[]> {
  const limit = Math.min(Math.max(opts.limit ?? 100, 1), 500);
  try {
    let q = admin()
      .from('hq_audit_events')
      .select('id, at, actor_nex_id, action, target_table, target_id, details')
      .in(
        'action',
        opts.action && opts.action !== 'all' ? [opts.action] : NEX_ID_ACTIONS,
      )
      .order('at', { ascending: false })
      .limit(limit);
    if (opts.before) q = q.lt('at', opts.before);
    const { data, error } = await q;
    if (error) return [];
    return ((data ?? []) as AuditRow[]).map(toRegEvent);
  } catch {
    return [];
  }
}

export interface RegistrationBucketCounts {
  created: number;
  claimed: number;
  reset: number;
  deleted: number;
  suspended: number;
  restored: number;
  total: number;
}

/**
 * Count each lifecycle action since `sinceIso`. Used by the HQ
 * dashboard tiles + the registrations list header.
 */
export async function countRegistrationsByAction(
  sinceIso: string,
): Promise<RegistrationBucketCounts> {
  const zero: RegistrationBucketCounts = {
    created: 0, claimed: 0, reset: 0, deleted: 0, suspended: 0, restored: 0, total: 0,
  };
  const pairs: Array<[keyof RegistrationBucketCounts, NexIdLifecycleAction]> = [
    ['created', 'nex_id.created'],
    ['claimed', 'nex_id.claimed'],
    ['reset', 'nex_id.reset'],
    ['deleted', 'nex_id.deleted'],
    ['suspended', 'nex_id.suspended'],
    ['restored', 'nex_id.restored'],
  ];
  try {
    const results = await Promise.all(
      pairs.map(async ([, action]) => {
        const { count, error } = await admin()
          .from('hq_audit_events')
          .select('*', { count: 'exact', head: true })
          .eq('action', action)
          .gte('at', sinceIso);
        if (error) return 0;
        return count ?? 0;
      }),
    );
    const out = { ...zero };
    for (let i = 0; i < pairs.length; i++) {
      const [key] = pairs[i]!;
      const n = results[i] ?? 0;
      out[key] = n;
      out.total += n;
    }
    return out;
  } catch {
    return zero;
  }
}

/**
 * Return every lifecycle event for a single NEX ID, oldest first.
 * The per-account investigation view walks this timeline.
 */
export async function listRegistrationsForNexId(
  nexId: string,
  limit = 200,
): Promise<RegistrationEvent[]> {
  try {
    const { data, error } = await admin()
      .from('hq_audit_events')
      .select('id, at, actor_nex_id, action, target_table, target_id, details')
      .in('action', NEX_ID_ACTIONS)
      .eq('target_id', nexId)
      .order('at', { ascending: true })
      .limit(limit);
    if (error) return [];
    return ((data ?? []) as AuditRow[]).map(toRegEvent);
  } catch {
    return [];
  }
}

/**
 * Infer the current lifecycle state for a NEX ID from its events.
 * Prefers the most recent `deleted` or `claimed`; falls back to
 * `guest` on `created` / `reset`. Returns `unknown` when the id has
 * no recorded events (e.g. created before the audit wiring landed).
 */
export function inferCurrentState(
  events: RegistrationEvent[],
): 'guest' | 'claimed' | 'suspended' | 'deleted' | 'unknown' {
  if (!events.length) return 'unknown';
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.action === 'nex_id.deleted') return 'deleted';
    if (e.action === 'nex_id.suspended') return 'suspended';
    if (e.action === 'nex_id.restored') return 'guest';
    if (e.action === 'nex_id.claimed') return 'claimed';
    if (e.action === 'nex_id.reset') return 'guest';
    if (e.action === 'nex_id.created') return 'guest';
  }
  return 'unknown';
}

/**
 * Group newest-first events by registration source (the `source`
 * field in `details`). For the HQ dashboard "where are signups
 * coming from" tile.
 */
export async function countRegistrationSources(
  sinceIso: string,
  limit = 5000,
): Promise<Array<{ source: string; count: number }>> {
  try {
    const { data, error } = await admin()
      .from('hq_audit_events')
      .select('details')
      .eq('action', 'nex_id.created')
      .gte('at', sinceIso)
      .limit(limit);
    if (error) return [];
    const counts = new Map<string, number>();
    for (const row of (data ?? []) as Array<{ details: Record<string, unknown> | null }>) {
      const src = (row.details?.source as string | undefined) ?? 'unknown';
      counts.set(src, (counts.get(src) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count);
  } catch {
    return [];
  }
}
