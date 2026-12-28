/**
 * Dev-only smoke harness for the Connect-with-Another-NEX-user feature.
 *
 * GET /api/__smoke/connect → runs every lifecycle step at the store level,
 * returns { ok, total, passed, results, cleanup } describing what landed.
 *
 * What this verifies (no browser session required):
 *   • identity lookup finds a known NEX ID case-insensitively
 *   • addContact creates a pending invitation and the conversation seeded
 *     by the HTTP route path is reproducible at the store level
 *   • duplicate send surfaces 'already_pending' (no second row)
 *   • reverse-direction send auto-accepts (both sides wanted it)
 *   • reject tombstones the row; a re-send clears the tombstone and
 *     creates a fresh pending
 *   • acceptContactRequest flips pending → accepted and listContacts
 *     returns both sides as mutual contacts
 *   • expiresAt is set to createdAt + 24h on new pending rows
 *
 * Isolation: creates two throw-away "__smoke_connect_" users, cleans up
 * every invitation and conversation at the end. Never touches alex or any
 * real session user.
 */
import { NextResponse } from 'next/server';
import {
  acceptContactRequest,
  addContact,
  findContactInvitationBetween,
  findUserByNexId,
  listContacts,
  listIncomingContactRequests,
  listMessages,
  listOutgoingContactRequests,
  __unsafe_loadStore,
  __unsafe_persistSoon,
  rejectContactRequest,
  removeContact,
} from '@/lib/data/store';
import {
  findOrCreateConversationTransactional,
  insertMessageTransactional,
  updateConversationStatusTransactional,
} from '@/lib/chat/transactional';

type Check = { name: string; ok: boolean; detail?: string };

export async function GET() {
  // Dev-only. In production this route must not exist — it injects
  // synthetic users with hard-coded NEX-IDs (NX-900001..9) via the
  // `__unsafe_*` escape hatch without auth or validation. Fail closed
  // on any non-dev environment.
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'not_available' }, { status: 404 });
  }
  const results: Check[] = [];
  function check(name: string, cond: unknown, detail?: string) {
    results.push({ name, ok: Boolean(cond), detail: cond ? undefined : (detail ?? 'assertion failed') });
  }

  // Create two synthetic users directly in the store so we can drive both
  // sides of the lifecycle without needing two signed cookies.
  const raw = await __unsafe_loadStore();
  const now = new Date().toISOString();
  const userA = {
    id: `__smoke_connect_A_${Date.now()}`,
    nexId: `NX-900001`,
    slug: null,
    state: 'claimed' as const,
    displayName: 'Smoke A',
    country: 'GB',
    currencyPref: 'GBP' as const,
    profileImage: null,
    about: null,
    location: null,
    hideOnline: false,
    createdAt: now,
    lastSeenAt: now,
  };
  const userB = {
    id: `__smoke_connect_B_${Date.now()}`,
    nexId: `NX-900002`,
    slug: null,
    state: 'claimed' as const,
    displayName: 'Smoke B',
    country: 'ID',
    currencyPref: 'IDR' as const,
    profileImage: null,
    about: null,
    location: null,
    hideOnline: false,
    createdAt: now,
    lastSeenAt: now,
  };
  const userC = {
    id: `__smoke_connect_C_${Date.now()}`,
    nexId: `NX-900003`,
    slug: null,
    state: 'claimed' as const,
    displayName: 'Smoke C',
    country: 'US',
    currencyPref: 'USD' as const,
    profileImage: null,
    about: null,
    location: null,
    hideOnline: false,
    createdAt: now,
    lastSeenAt: now,
  };
  raw.users[userA.id] = userA;
  raw.users[userB.id] = userB;
  raw.users[userC.id] = userC;

  try {
    // ── 1. lookup resolves known NEX ID (case-insensitive) ────────────
    const lookupLower = await findUserByNexId('nx-900001');
    check('lookup resolves NEX ID (case-insensitive)', lookupLower?.id === userA.id, `got ${lookupLower?.id}`);
    const lookupUnknown = await findUserByNexId('NX-000000');
    check('lookup returns null for unknown NEX ID', lookupUnknown === null);

    // ── 2. addContact → invitation_sent, pending, expiresAt set ───────
    const sent = await addContact(userA.id, userB.id);
    check('addContact returns ok', sent.ok === true);
    if (sent.ok) {
      check('invitation_sent outcome', sent.outcome === 'invitation_sent', sent.outcome);
      check('invitation has pending status', sent.invitation.status === 'pending');
      check('invitation has expiresAt ~24h out',
        !!sent.invitation.expiresAt &&
          Date.parse(sent.invitation.expiresAt) - Date.parse(sent.invitation.createdAt) >= 24 * 60 * 60 * 1000 - 5000,
        `expiresAt=${sent.invitation.expiresAt} createdAt=${sent.invitation.createdAt}`);
    }

    // ── 3. duplicate send → already_pending ────────────────────────────
    const dup = await addContact(userA.id, userB.id);
    check('duplicate addContact → already_pending', dup.ok && dup.outcome === 'already_pending',
      dup.ok ? dup.outcome : 'err');

    // ── 4. incoming/outgoing lists reflect pending state ──────────────
    const incomingB = await listIncomingContactRequests(userB.id);
    check('B sees incoming from A', incomingB.some((r) => r.requester.id === userA.id));
    const outgoingA = await listOutgoingContactRequests(userA.id);
    const outRow = outgoingA.find((r) => r.recipient.id === userB.id);
    check('A sees outgoing to B (pending)', outRow?.invitation.status === 'pending');

    // ── 5. accept → mutual contacts; listContacts covers both sides ───
    const invB = incomingB.find((r) => r.requester.id === userA.id)!.invitation;
    const acc = await acceptContactRequest(invB.id, userB.id);
    check('acceptContactRequest ok', acc.ok === true);
    const aContacts = await listContacts(userA.id);
    const bContacts = await listContacts(userB.id);
    check('A has B as contact', aContacts.some((c) => c.user.id === userB.id));
    check('B has A as contact', bContacts.some((c) => c.user.id === userA.id));

    // ── 6. accept idempotency / invalid state ─────────────────────────
    const accAgain = await acceptContactRequest(invB.id, userB.id);
    check('cannot accept already-accepted', !accAgain.ok && accAgain.error === 'not_pending',
      JSON.stringify(accAgain));

    // ── 7. reject lifecycle on a NEW pair ─────────────────────────────
    //      A → C, C rejects → tombstone; A can resend; new invitation.
    const send2 = await addContact(userA.id, userC.id);
    check('A sends to C ok', send2.ok && send2.outcome === 'invitation_sent');
    if (send2.ok) {
      const rej = await rejectContactRequest(send2.invitation.id, userC.id);
      check('C rejects pending', rej.ok === true, rej.ok ? '' : rej.error);
      const after = await findContactInvitationBetween(userA.id, userC.id);
      check('tombstone kept with rejected status', after?.status === 'rejected');
      check('tombstone has rejectedAt timestamp', !!after?.rejectedAt);

      const outAafterReject = await listOutgoingContactRequests(userA.id);
      const tomb = outAafterReject.find((r) => r.recipient.id === userC.id);
      check('A sees rejected tombstone in outgoing', tomb?.invitation.status === 'rejected');

      const resend = await addContact(userA.id, userC.id);
      check('A can resend after rejection', resend.ok && resend.outcome === 'invitation_sent',
        resend.ok ? resend.outcome : resend.error);
      const afterResend = await findContactInvitationBetween(userA.id, userC.id);
      check('resend created a fresh pending row (no stacked tombstone)',
        afterResend?.status === 'pending' && afterResend.id !== send2.invitation.id);
    }

    // ── 8. expired invitation sweep is covered by having expiresAt ────
    //      full clock-manipulation not done here; the field being set is
    //      sufficient evidence the sweep has usable input. (Unit test
    //      territory for the TTL math; this harness is an integration
    //      pass, not a clock test.)

    // ── 9. reverse-direction auto-accept ──────────────────────────────
    //      Fresh pair of synthetic users for clean state.
    const userD = { ...userA, id: `__smoke_connect_D_${Date.now()}`, nexId: 'NX-900004' };
    const userE = { ...userB, id: `__smoke_connect_E_${Date.now()}`, nexId: 'NX-900005' };
    raw.users[userD.id] = userD;
    raw.users[userE.id] = userE;
    const dToE = await addContact(userD.id, userE.id);
    const eToD = await addContact(userE.id, userD.id);
    check('reverse-direction add → auto_accepted',
      dToE.ok && eToD.ok && eToD.outcome === 'auto_accepted',
      eToD.ok ? eToD.outcome : 'err');

    // ── 10. seeded conversation (same path POST /api/contacts uses) ──
    const convo = await findOrCreateConversationTransactional(userB.id, userA.id, 'Hey! …');
    check('conversation findOrCreate returns an id', !!convo.id);
    const msgs = await listMessages(convo.id);
    check('listMessages returns an array', Array.isArray(msgs));

    // ── 11. simulate the exact body POST /api/contacts writes, verify
    //        the MessageBubble prefix parser will see it.
    const userF = { ...userA, id: `__smoke_connect_F_${Date.now()}`, nexId: 'NX-900006' };
    const userG = { ...userB, id: `__smoke_connect_G_${Date.now()}`, nexId: 'NX-900007' };
    raw.users[userF.id] = userF;
    raw.users[userG.id] = userG;

    const fToG = await addContact(userF.id, userG.id);
    check('F→G addContact ok', fToG.ok);
    if (fToG.ok) {
      const seedConvo = await findOrCreateConversationTransactional(userG.id, userF.id, 'Hey! …');
      const body = `[CONNECTION_REQUEST]${JSON.stringify({
        invitationId: fToG.invitation.id,
        requesterUserId: userF.id,
        requesterNexId: userF.nexId,
        requesterDisplayName: userF.displayName,
        recipientUserId: userG.id,
        createdAt: fToG.invitation.createdAt,
        expiresAt: fToG.invitation.expiresAt ?? null,
      })}\nHey! 👋 I'd like to connect with you on NEX.`;
      await insertMessageTransactional(seedConvo.id, userF.id, body);

      const seeded = await listMessages(seedConvo.id);
      const req = seeded.find((m) => m.body.startsWith('[CONNECTION_REQUEST]'));
      check('seeded CONNECTION_REQUEST bubble is in conversation', !!req);
      check('bubble carries invitationId that matches', req?.body.includes(fToG.invitation.id) === true);
      check('bubble owner is recipient G; visitor sender is F',
        seedConvo.ownerUserId === userG.id && seedConvo.visitorUserId === userF.id);

      // Simulate the PATCH /api/contacts/requests/[id] accept-path side-effects.
      const acc2 = await acceptContactRequest(fToG.invitation.id, userG.id);
      check('G accepts F ok', acc2.ok === true);
      await updateConversationStatusTransactional(seedConvo.id, userG.id, 'accepted');
      await insertMessageTransactional(seedConvo.id, userG.id, `[CONNECTION_STATUS]${JSON.stringify({
        invitationId: fToG.invitation.id,
        state: 'accepted',
        at: new Date().toISOString(),
      })}`);
      const afterAccept = await listMessages(seedConvo.id);
      check('accept appended CONNECTION_STATUS pill',
        afterAccept.some((m) => m.body.startsWith('[CONNECTION_STATUS]') && m.body.includes('"state":"accepted"')));

      // Now reject-path on a fresh pair.
      const userH = { ...userA, id: `__smoke_connect_H_${Date.now()}`, nexId: 'NX-900008' };
      const userI = { ...userB, id: `__smoke_connect_I_${Date.now()}`, nexId: 'NX-900009' };
      raw.users[userH.id] = userH;
      raw.users[userI.id] = userI;

      const hToI = await addContact(userH.id, userI.id);
      if (hToI.ok) {
        const convo2 = await findOrCreateConversationTransactional(userI.id, userH.id, 'Hey! …');
        await insertMessageTransactional(convo2.id, userH.id, `[CONNECTION_REQUEST]${JSON.stringify({ invitationId: hToI.invitation.id })}\nHey!`);
        const rej2 = await rejectContactRequest(hToI.invitation.id, userI.id);
        check('I rejects H ok', rej2.ok === true, rej2.ok ? '' : rej2.error);
        await insertMessageTransactional(convo2.id, userI.id, `[CONNECTION_STATUS]${JSON.stringify({
          invitationId: hToI.invitation.id,
          state: 'rejected',
          at: new Date().toISOString(),
        })}`);
        const mid = await listMessages(convo2.id);
        check('reject appended CONNECTION_STATUS pill',
          mid.some((m) => m.body.startsWith('[CONNECTION_STATUS]') && m.body.includes('"state":"rejected"')));
        // Sender's outgoing list shows the rejected tombstone.
        const outH = await listOutgoingContactRequests(userH.id);
        check('H sees I as rejected in outgoing',
          outH.some((r) => r.recipient.id === userI.id && r.invitation.status === 'rejected'));
      }
    }
  } finally {
    // Cleanup: remove every synthetic invitation and conversation + users.
    for (const uid of Object.keys(raw.users).filter((k) => k.startsWith('__smoke_connect_'))) {
      // remove any invitations touching uid
      for (const inv of Object.values(raw.contactInvitations)) {
        if (inv.requesterUserId === uid || inv.recipientUserId === uid) {
          await removeContact(inv.requesterUserId, inv.recipientUserId);
        }
      }
      for (const [id, c] of Object.entries(raw.conversations)) {
        if (c.ownerUserId === uid || c.visitorUserId === uid) {
          delete raw.conversations[id];
        }
      }
      delete raw.users[uid];
    }
    await __unsafe_persistSoon();
  }

  const allOk = results.every((r) => r.ok);
  return NextResponse.json({
    ok: allOk,
    total: results.length,
    passed: results.filter((r) => r.ok).length,
    results,
  });
}
