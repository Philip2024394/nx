/**
 * Server-side query helpers for the HQ dashboard.
 *
 * All queries run through the service-role client. Callers MUST have
 * already passed `requireAdmin` — these helpers do NOT re-check.
 *
 * Everything here reads from analytics / error_log / audit tables.
 * Nothing here reads conversation contents, PIN hashes, or payment
 * secrets: HQ is deliberately not a route to arbitrary user data.
 */
import 'server-only';
import { admin } from '../../server/supabase-admin';

export interface TimeRange {
  sinceIso: string;
  label: '24h' | '7d' | '30d';
}

export function rangeFor(label: TimeRange['label']): TimeRange {
  const now = Date.now();
  const hours = label === '24h' ? 24 : label === '7d' ? 24 * 7 : 24 * 30;
  return { sinceIso: new Date(now - hours * 3600_000).toISOString(), label };
}

async function safeCount(table: string, since: string): Promise<number> {
  try {
    const { count, error } = await admin()
      .from(table)
      .select('*', { count: 'exact', head: true })
      .gte('at', since);
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

async function safeCountEq(
  table: string,
  since: string,
  col: string,
  val: string,
): Promise<number> {
  try {
    const { count, error } = await admin()
      .from(table)
      .select('*', { count: 'exact', head: true })
      .gte('at', since)
      .eq(col, val);
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

export interface OverviewStats {
  since: string;
  pageviews: number;
  unique_visitors_estimate: number; // distinct session_fp count
  signins_total: number;
  signins_first_seen: number;
  signins_claim: number;
  funnel: Array<{ name: string; count: number }>;
  errors_total: number;
  errors_fatal: number;
  errors_critical: number;
  errors_security: number;
}

export async function getOverview(range: TimeRange): Promise<OverviewStats> {
  const [pv, signins_total, signins_first_seen, signins_claim] = await Promise.all([
    safeCount('page_view', range.sinceIso),
    safeCount('signin_event', range.sinceIso),
    safeCountEq('signin_event', range.sinceIso, 'kind', 'first_seen'),
    safeCountEq('signin_event', range.sinceIso, 'kind', 'claim'),
  ]);

  // Unique visitors — approximate with distinct session_fp.
  let unique_visitors_estimate = 0;
  try {
    const { data } = await admin()
      .from('page_view')
      .select('session_fp')
      .gte('at', range.sinceIso)
      .not('session_fp', 'is', null)
      .limit(10000);
    const set = new Set<string>();
    for (const r of data ?? []) {
      const fp = (r as { session_fp: string | null }).session_fp;
      if (fp) set.add(fp);
    }
    unique_visitors_estimate = set.size;
  } catch {
    // ignore
  }

  // Funnel counts
  const funnelNames = [
    'landing_visited',
    'signup_started',
    'signup_completed',
    'chat_opened',
    'chat_first_message',
    'shop_viewed',
    'shop_message_sent',
    'checkout_opened',
  ];
  const funnel = await Promise.all(
    funnelNames.map(async (name) => ({
      name,
      count: await safeCountEq('funnel_event', range.sinceIso, 'name', name),
    })),
  );

  // Errors by severity (occurred_at, not at)
  async function errCount(sev?: string): Promise<number> {
    try {
      let q = admin()
        .from('error_log')
        .select('*', { count: 'exact', head: true })
        .gte('occurred_at', range.sinceIso);
      if (sev) q = q.eq('severity', sev);
      const { count, error } = await q;
      if (error) return 0;
      return count ?? 0;
    } catch {
      return 0;
    }
  }

  const [errors_total, errors_fatal, errors_critical, errors_security] = await Promise.all([
    errCount(),
    errCount('fatal'),
    errCount('critical'),
    errCount('security'),
  ]);

  return {
    since: range.sinceIso,
    pageviews: pv,
    unique_visitors_estimate,
    signins_total,
    signins_first_seen,
    signins_claim,
    funnel,
    errors_total,
    errors_fatal,
    errors_critical,
    errors_security,
  };
}

export interface CountryBreakdown {
  country: string | null;
  count: number;
}

export async function getGeoBreakdown(range: TimeRange, limit = 30): Promise<CountryBreakdown[]> {
  try {
    const { data } = await admin()
      .from('page_view')
      .select('country')
      .gte('at', range.sinceIso)
      .limit(50000);
    const counts = new Map<string | null, number>();
    for (const r of data ?? []) {
      const c = (r as { country: string | null }).country ?? null;
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([country, count]) => ({ country, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  } catch {
    return [];
  }
}

export interface RecentError {
  id: string;
  occurred_at: string;
  route: string | null;
  http_method: string | null;
  http_status: number | null;
  error_code: string | null;
  severity: string;
  error_message: string;
  correlation_id: string;
}

export async function getRecentErrors(limit = 100): Promise<RecentError[]> {
  try {
    const { data } = await admin()
      .from('error_log')
      .select(
        'id, occurred_at, route, http_method, http_status, error_code, severity, error_message, correlation_id',
      )
      .order('occurred_at', { ascending: false })
      .limit(limit);
    return (data ?? []) as unknown as RecentError[];
  } catch {
    return [];
  }
}

export interface AuditRow {
  id: string;
  at: string;
  actor_nex_id: string | null;
  action: string;
  target_table: string;
  target_id: string;
  details: Record<string, unknown>;
}

export async function getRecentAudit(limit = 100): Promise<AuditRow[]> {
  try {
    const { data } = await admin()
      .from('hq_audit_events')
      .select('id, at, actor_nex_id, action, target_table, target_id, details')
      .order('at', { ascending: false })
      .limit(limit);
    return (data ?? []) as unknown as AuditRow[];
  } catch {
    return [];
  }
}

export interface UserCounts {
  new_users: number;
  new_buyers: number;
  returning: number;
}

export async function getUserCounts(range: TimeRange): Promise<UserCounts> {
  const new_users = await safeCountEq('signin_event', range.sinceIso, 'kind', 'first_seen');
  const new_buyers = await safeCountEq('signin_event', range.sinceIso, 'kind', 'claim');
  const returning = await safeCountEq('signin_event', range.sinceIso, 'kind', 'return');
  return { new_users, new_buyers, returning };
}
