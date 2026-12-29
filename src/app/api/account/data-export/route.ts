/**
 * GET /api/account/data-export — portable copy of the caller's own
 * account data (GDPR Article 20, "right to data portability").
 *
 * Scope honesty
 * -------------
 * NEX today persists primary account data in the JSON store at
 * `data/store.json` (see src/lib/data/store.ts). Supabase binding is
 * optional and not all tables are promoted yet; when the binding is
 * absent we say so in the manifest rather than pretending the export
 * is exhaustive. Live-media uploads land on local disk under
 * `public/uploads/live-media/...` and are referenced by URL from the
 * records we already include — the URLs are returned so the caller
 * (or a data-portability tool) can fetch them separately.
 *
 * What the export contains
 * ------------------------
 * For the authenticated user:
 *   - account        — the user row (own identity, preferences, slug)
 *   - sessions       — sid rows where userId === me (no cookie values;
 *                      the raw sid is the signing material and is NOT
 *                      stored server-side in a readable form)
 *   - conversations  — rows where ownerUserId or visitorUserId === me
 *   - messages       — rows the caller authored, PLUS rows the caller
 *                      received inside their own conversations
 *   - products       — rows where shopUserId === me
 *   - subscription   — their shop subscription, if any
 *   - baskets        — rows where owner or visitor === me
 *   - quotes         — rows where visitorUserId === me (customer side)
 *                      PLUS rows where any product's shopUserId === me
 *                      (business side)
 *   - contactInvitations — rows touching the caller in either direction
 *   - statuses       — own status rows + contributions authored by me
 *   - statusViews    — rows the caller recorded as viewer
 *   - statusMentions — rows that mention the caller
 *   - abuseReports   — rows the caller filed (reports ABOUT them are
 *                      withheld — the subject of a complaint is not
 *                      entitled to see the reporter's identity)
 *   - mediaReferences — URL list reconstructed from the above records
 *
 * The manifest records which `source` populated each section:
 *   - 'json'          — came from the JSON store
 *   - 'supabase'      — came from the bound Supabase project
 *   - 'unavailable'   — the source exists but could not be queried
 *                       (e.g. Supabase not bound, or query failed)
 *
 * Security
 * --------
 *   - Same-origin check — this is the user's whole data file, do not
 *     let a cross-origin page scrape it via <img src=...>.
 *   - Rate limit 3 per 5 minutes per user — the export is read-only but
 *     non-trivial in size; this stops a hostile tab fanning out.
 *   - Deleted accounts get a short "already-deleted" payload rather
 *     than the full set — their user row has been anonymised, and we
 *     will not reconstruct it from the retained conversation refs.
 *   - force-dynamic — this response is per-user, never cacheable.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { __unsafe_loadStore } from '@/lib/data/store';
import { supabaseEnvOrNull } from '@/lib/supabase/env';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type SourceTag = 'json' | 'supabase' | 'unavailable';

interface SectionManifest {
  source: SourceTag;
  rowCount: number;
  detail?: string;
}

export async function GET(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }

  const me = await getOrCreateVisitor();

  if (!allow(`account-export:${me.id}`, 3, 5 * 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  if (me.state === 'deleted') {
    return NextResponse.json({
      ok: true,
      alreadyDeleted: true,
      note:
        'This account has been anonymised. Only the retired user row is returned; related conversations are kept to preserve the other party\'s history and are not included here.',
      account: me,
      generatedAt: new Date().toISOString(),
    });
  }

  const s = await __unsafe_loadStore();
  const myId = me.id;

  const sessions = Object.values(s.sessions).filter((x) => x.userId === myId);
  const myProductIds = new Set(
    Object.values(s.products).filter((p) => p.shopUserId === myId).map((p) => p.id),
  );
  const products = Object.values(s.products).filter((p) => p.shopUserId === myId);
  const subscription = s.subscriptions[myId] ?? null;

  const conversations = Object.values(s.conversations).filter(
    (c) => c.ownerUserId === myId || c.visitorUserId === myId,
  );
  const conversationIds = new Set(conversations.map((c) => c.id));

  const messages = Object.values(s.messages).filter(
    (m) => m.senderUserId === myId || conversationIds.has(m.conversationId),
  );

  const baskets = Object.entries(s.baskets)
    .filter(([key]) => {
      const parts = key.split(':');
      return parts.length === 2 && (parts[0] === myId || parts[1] === myId);
    })
    .map(([key, basket]) => ({ key, basket }));

  const quotes = Object.values(s.quotes).filter((q) => {
    if (q.visitorUserId === myId) return true;
    // Business-side: any line item references one of my products
    return (q.items ?? []).some((item) => myProductIds.has(item.productId));
  });

  const contactInvitations = Object.values(s.contactInvitations).filter(
    (inv) => inv.requesterUserId === myId || inv.recipientUserId === myId,
  );

  const statuses = Object.values(s.statuses).filter(
    (st) => st.ownerUserId === myId || st.contributorUserId === myId,
  );
  const statusViews = Object.values(s.statusViews).filter((v) => v.viewerUserId === myId);
  const statusMentions = Object.values(s.statusMentions).filter(
    (m) => m.mentionedUserId === myId,
  );

  // Abuse reports FILED BY the caller. Reports about the caller are
  // intentionally withheld — the subject of a complaint is not entitled
  // to see the reporter's identity.
  const abuseReports = Object.values(s.abuseReports).filter(
    (r) => r.reporterUserId === myId,
  );

  // Collect media URLs referenced across the included records so the
  // caller can fetch them separately. Local-upload paths look like
  // "/uploads/live-media/<yyyymmdd>/<id>.<ext>" and ship inside status
  // payloads. Messages don't have dedicated media fields today — any
  // media there is already captured by its parent status reference.
  const mediaReferences: string[] = [];
  const pushIfUrl = (v: unknown): void => {
    if (typeof v === 'string' && (v.startsWith('/uploads/') || v.startsWith('/live-media/'))) {
      mediaReferences.push(v);
    }
  };
  for (const st of statuses) {
    pushIfUrl(st.media?.src);
    for (const overlay of st.overlays ?? []) {
      pushIfUrl(overlay.src);
    }
  }

  const supabase = supabaseEnvOrNull();
  const supabaseTag: SourceTag = supabase ? 'unavailable' : 'unavailable';
  const supabaseDetail = supabase
    ? 'bound but tables not promoted yet — JSON store is authoritative at this time'
    : 'env absent or mismatched — JSON store is authoritative at this time';

  const manifest: Record<string, SectionManifest> = {
    account:            { source: 'json', rowCount: 1 },
    sessions:           { source: 'json', rowCount: sessions.length },
    conversations:      { source: 'json', rowCount: conversations.length },
    messages:           { source: 'json', rowCount: messages.length },
    products:           { source: 'json', rowCount: products.length },
    subscription:       { source: 'json', rowCount: subscription ? 1 : 0 },
    baskets:            { source: 'json', rowCount: baskets.length },
    quotes:             { source: 'json', rowCount: quotes.length },
    contactInvitations: { source: 'json', rowCount: contactInvitations.length },
    statuses:           { source: 'json', rowCount: statuses.length },
    statusViews:        { source: 'json', rowCount: statusViews.length },
    statusMentions:     { source: 'json', rowCount: statusMentions.length },
    abuseReports:       { source: 'json', rowCount: abuseReports.length },
    mediaReferences:    { source: 'json', rowCount: mediaReferences.length },
  };

  const unreachable: Array<{ source: string; reason: string }> = [];
  unreachable.push({ source: 'supabase', reason: supabaseDetail });
  // Live-media is local filesystem; referenced URLs are included.
  // External backups (if any) are explicitly out of scope.
  unreachable.push({
    source: 'backups',
    reason:
      'operational backups are not queried from this endpoint; they are discarded on the standard retention window and are not individually indexable per user',
  });

  const body = {
    ok: true,
    service: 'nx',
    generatedAt: new Date().toISOString(),
    user: { id: me.id, nexId: me.nexId, state: me.state },
    manifest,
    unreachable,
    data: {
      account: me,
      sessions,
      conversations,
      messages,
      products,
      subscription,
      baskets,
      quotes,
      contactInvitations,
      statuses,
      statusViews,
      statusMentions,
      abuseReports,
      mediaReferences,
    },
    supabase: {
      bound: Boolean(supabase),
      projectRef: supabase?.projectRef ?? null,
      source: supabaseTag,
      detail: supabaseDetail,
    },
  };

  // Quiet the unused-variable linter without widening the API surface.
  void supabaseTag;

  return NextResponse.json(body, {
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      // Hint to browsers that this is a downloadable data payload.
      'Content-Disposition': `attachment; filename="nex-account-${me.id.slice(0, 8)}.json"`,
    },
  });
}
