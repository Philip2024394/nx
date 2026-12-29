/**
 * POST /api/account/data-delete — GDPR Article 17, "right to erasure".
 *
 * This is the dedicated GDPR entry point for account deletion. It is a
 * thin wrapper over the same cascade used by DELETE /api/account:
 *   - deleteAccount(me.id) runs the full JSON-store cascade (see
 *     src/lib/data/store.ts) — revokes every session, deletes products
 *     and subscriptions and baskets and invitations, anonymises quote
 *     PII, flips the user row to state='deleted' with PII cleared.
 *   - Supabase-bound surfaces are reported honestly: today the JSON
 *     store is authoritative, so the Supabase `source` in the response
 *     is 'unavailable' until the migration batch is applied.
 *   - The sid cookie is expired so the next request is a fresh guest.
 *
 * Why a second route beside DELETE /api/account:
 *   - DELETE /api/account is the account-settings "Delete account"
 *     action — a UI affordance. This endpoint exists so the GDPR
 *     surface is nameable and discoverable at a stable URL, and so
 *     the response manifest can call out which sources were reached
 *     without widening the existing settings handler's contract.
 *   - Behaviourally the two paths MUST stay equivalent — that is, any
 *     data this endpoint deletes, the settings DELETE also deletes;
 *     they share the same `deleteAccount()` cascade so they do.
 *
 * Honest limits called out in the response payload (not swallowed):
 *   - Conversations + messages are retained for the counter-party's
 *     history; the user row renders as "Deleted account".
 *   - Operational backups are not reached. They age out on the
 *     configured retention window.
 *   - Supabase rows (when the migration batch is applied) will be
 *     handled by the same cascade at that time; until then the manifest
 *     says `unavailable` for that source rather than claiming success.
 *
 * Security
 * --------
 *   - Same-origin check — this is a destructive POST; a stray cross-
 *     origin request must not take the account.
 *   - Rate limit 3 per 60s per user (parity with DELETE /api/account).
 *   - Body must be JSON with { confirm: true }. No body / unknown body
 *     → 400 not_confirmed. The confirmation is a deliberate second
 *     signal, not a password re-prompt (no passwords exist).
 *   - Idempotent: a repeat call on an already-deleted account returns
 *     200 with `alreadyDeleted: true` rather than 4xx.
 *   - force-dynamic — never cached.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { deleteAccount } from '@/lib/data/store';
import { supabaseEnvOrNull } from '@/lib/supabase/env';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const COOKIE = 'nex_sid';

type SourceTag = 'json' | 'supabase' | 'unavailable';

interface SourceReport {
  source: SourceTag;
  detail: string;
}

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }

  const me = await getOrCreateVisitor();

  if (!allow(`account-delete:${me.id}`, 3, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  if (me.state === 'deleted') {
    const res = NextResponse.json({
      ok: true,
      alreadyDeleted: true,
      user: { id: me.id, nexId: me.nexId, state: me.state },
    });
    res.cookies.set(COOKIE, '', { path: '/', maxAge: 0 });
    return res;
  }

  let body: unknown = null;
  try { body = await req.json(); } catch { /* body is required — handled below */ }
  const confirmed = typeof body === 'object'
    && body !== null
    && (body as { confirm?: unknown }).confirm === true;
  if (!confirmed) {
    return NextResponse.json(
      {
        error: 'not_confirmed',
        hint: 'POST a JSON body of { "confirm": true } to execute the erasure.',
      },
      { status: 400 },
    );
  }

  const priorState = me.state;
  const report = await deleteAccount(me.id);
  if (!report) {
    return NextResponse.json({ error: 'delete_failed' }, { status: 400 });
  }

  const supabase = supabaseEnvOrNull();
  const supabaseReport: SourceReport = supabase
    ? {
        source: 'unavailable',
        detail:
          'Supabase env is bound but user-data tables are not promoted yet; the JSON cascade is the authoritative erasure path today.',
      }
    : {
        source: 'unavailable',
        detail:
          'Supabase env is not bound in this process; the JSON cascade is the authoritative erasure path today.',
      };

  const retained: Array<{ kind: string; count: number; reason: string }> = [
    {
      kind: 'conversations',
      count: report.conversationsRetained,
      reason:
        'kept so the counter-party retains their own copy of the history; the user row renders as "Deleted account"',
    },
    {
      kind: 'messages',
      count: report.messagesRetained,
      reason:
        'kept with their parent conversation; sender identity resolves to the anonymised user row',
    },
  ];

  const unreachable: Array<{ source: string; reason: string }> = [
    {
      source: 'supabase',
      reason: supabaseReport.detail,
    },
    {
      source: 'backups',
      reason:
        'operational backups are not addressable per-user; they age out on the configured retention window',
    },
    {
      source: 'other-devices',
      reason:
        'any client that previously fetched your data holds its own copy until it refetches — the server cannot reach those caches',
    },
  ];

  const res = NextResponse.json({
    ok: true,
    service: 'nx',
    completedAt: new Date().toISOString(),
    user: { id: me.id, priorState },
    sources: {
      json: {
        source: 'json' as SourceTag,
        detail: 'JSON-store cascade executed; see `report` for per-table counts.',
      },
      supabase: supabaseReport,
    },
    report,
    retained,
    unreachable,
  });
  // Expire the sid cookie so the caller re-enters as a fresh guest.
  res.cookies.set(COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
