/**
 * Dev-only one-shot: purge the removed demo accounts (maya) from the
 * running in-memory store so a dev-server restart isn't required to make
 * `/maya` 404. Idempotent — subsequent hits are no-ops.
 *
 *   POST /api/dev-cleanup-demo  → { removed: [...nexIds] }
 */
import { NextResponse } from 'next/server';
import { __unsafe_loadStore, __unsafe_persistSoon } from '@/lib/data/store';

const REMOVED_SLUGS = new Set(['maya']);
const REMOVED_NEX_IDS = new Set(['NX-100002']);

export async function POST() {
  // Dev-only. In production this route must not exist — it mutates the
  // store via the `__unsafe_*` escape hatch without auth and without
  // the normal validation path. Fail closed on any non-dev environment.
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'not_available' }, { status: 404 });
  }
  const s = await __unsafe_loadStore();
  const victims: string[] = [];
  const removedNex: string[] = [];
  for (const [id, u] of Object.entries(s.users)) {
    if ((u.slug && REMOVED_SLUGS.has(u.slug)) || REMOVED_NEX_IDS.has(u.nexId)) {
      victims.push(id);
      removedNex.push(u.nexId);
    }
  }
  if (victims.length === 0) return NextResponse.json({ removed: [], note: 'already clean' });

  const victimSet = new Set(victims);
  for (const id of victims) delete s.users[id];
  for (const [sid, sess] of Object.entries(s.sessions)) {
    if (victimSet.has(sess.userId)) delete s.sessions[sid];
  }
  for (const [cid, c] of Object.entries(s.conversations)) {
    if (victimSet.has(c.ownerUserId) || victimSet.has(c.visitorUserId)) delete s.conversations[cid];
  }
  for (const [mid, m] of Object.entries(s.messages)) {
    if (!s.conversations[m.conversationId]) delete s.messages[mid];
  }
  for (const [iid, inv] of Object.entries(s.contactInvitations)) {
    if (victimSet.has(inv.requesterUserId) || victimSet.has(inv.recipientUserId)) delete s.contactInvitations[iid];
  }
  for (const [bid, b] of Object.entries(s.baskets)) {
    if (victimSet.has(b.ownerUserId) || victimSet.has(b.visitorUserId)) delete s.baskets[bid];
  }
  await __unsafe_persistSoon();
  return NextResponse.json({ removed: removedNex });
}
