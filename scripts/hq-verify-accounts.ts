#!/usr/bin/env node
/**
 * HQ Managed Accounts — verification harness (owner-sealed 2026-12-28).
 *
 * Runs end-to-end data-plane assertions without hitting the HTTP surface.
 * The HTTP surface is covered separately by the admin gate + permission
 * helper's own tests.
 *
 * Checks:
 *   1. applyHqSeed is idempotent — running twice produces zero extra rows.
 *   2. 20 managed users exist with the HQ flags set and unique NX IDs.
 *   3. Profile round-trip through updateHqManagedUser (patch + verify).
 *   4. Product create/update/soft-delete through the HQ helpers.
 *   5. Post create + publish + soft-delete through the HQ helpers.
 *   6. Reply-as-user writes a Message with senderUserId = HQ account.
 *   7. Rejects a profile edit against a non-HQ-managed user.
 *   8. Persists through store flush + fresh load.
 *
 * Run:
 *   node --experimental-strip-types scripts/hq-verify-accounts.ts
 */
import { applyHqSeed } from '../src/lib/hq/accounts/apply-seed.ts';
import {
  __unsafe_loadStore,
  __unsafe_persistSoon,
  addMessage,
  findOrCreateConversation,
  createGuestUser,
} from '../src/lib/data/store.ts';
import {
  createHqLivePost,
  createHqMessage,
  createHqProduct,
  getHqAccountBundle,
  getHqManagedUser,
  listHqManagedUsers,
  publishHqLivePost,
  softDeleteHqLivePost,
  softDeleteHqProduct,
  updateHqManagedUser,
  updateHqProduct,
} from '../src/lib/hq/accounts/store.ts';
import { HQ_SEED_TOTAL_COUNT } from '../src/lib/hq/accounts/seed.ts';
import { getPost } from '../src/lib/live/store.ts';

const results: Array<{ name: string; ok: boolean; detail?: string }> = [];

function record(name: string, ok: boolean, detail?: string): void {
  results.push({ name, ok, ...(detail ? { detail } : {}) });
}

async function run(): Promise<void> {
  // 1. Idempotent seed
  const first = await applyHqSeed();
  const second = await applyHqSeed();
  record(
    'seed idempotent — second run adds no new rows',
    second.newlyCreated === 0,
    `first newly=${first.newlyCreated} second newly=${second.newlyCreated}`,
  );

  // 2. 20 managed users
  const managed = await listHqManagedUsers();
  record(
    `managed users count = ${HQ_SEED_TOTAL_COUNT}`,
    managed.length === HQ_SEED_TOTAL_COUNT,
    `actual=${managed.length}`,
  );
  const nexIds = new Set(managed.map((u) => u.nexId));
  record(
    'unique NEX IDs across managed accounts',
    nexIds.size === managed.length,
  );
  const allFlagged = managed.every(
    (u) => u.managedByHq === true && u.accountOwner === 'hq' && u.hqManagedAt,
  );
  record('every managed account has HQ flags set', allFlagged);

  // 3. Profile round-trip
  const target = managed.find((u) => u.slug === 'mira-maker');
  if (!target) {
    record('profile round-trip', false, 'mira-maker missing');
    return;
  }
  const originalTagline = target.tagline;
  const stamp = `verify-${Date.now()}`;
  await updateHqManagedUser(target.id, { tagline: stamp }, 'test-actor');
  const after = await getHqManagedUser(target.id);
  record(
    'profile patch persists',
    after?.tagline === stamp,
    `got ${after?.tagline}`,
  );
  await updateHqManagedUser(target.id, { tagline: originalTagline ?? null }, 'test-actor');

  // 4. Product lifecycle
  const product = await createHqProduct(
    target.id,
    {
      name: 'Harness Wallet',
      description: 'Verification-only product.',
      priceMinor: 4500,
      currency: 'GBP',
      images: [],
      published: true,
    },
    'test-actor',
  );
  record('createHqProduct returns product', !!product);
  if (!product) return;
  const patched = await updateHqProduct(product.id, { priceMinor: 5000 }, 'test-actor');
  record('updateHqProduct changes price', patched?.priceMinor === 5000);
  const deleted = await softDeleteHqProduct(product.id, 'test-actor');
  record('softDeleteHqProduct sets softDeletedAt + published=false',
    !!deleted?.softDeletedAt && deleted?.published === false);

  // 5. Post lifecycle
  const post = await createHqLivePost(
    target.id,
    { kind: 'text', caption: 'harness post', audience: 'public' },
    'test-actor',
  );
  record('createHqLivePost returns post', !!post);
  if (!post) return;
  const published = await publishHqLivePost(post.id, 'test-actor');
  record('publishHqLivePost sets lifecycle=published', published?.lifecycle === 'published');
  // Readable through the base live store (what /api/live/posts consumes).
  const viaFeed = await getPost(post.id);
  record('published post readable via live store', viaFeed?.lifecycle === 'published');
  const removed = await softDeleteHqLivePost(post.id, 'test-actor');
  record('softDeleteHqLivePost returns true', removed === true);

  // 6. Reply-as-user
  const visitor = await createGuestUser();
  const convo = await findOrCreateConversation(target.id, visitor.id);
  await addMessage(convo.id, visitor.id, 'hello from a guest');
  const replied = await createHqMessage(
    convo.id,
    'thanks for your message!',
    target.id,
    'test-actor',
  );
  record(
    'createHqMessage ok',
    replied.ok === true && 'message' in replied,
  );
  if (replied.ok) {
    record(
      'reply-as-user message has senderUserId = HQ account',
      replied.message.senderUserId === target.id,
    );
  }

  // 7. Permission target check — regular user cannot be patched by HQ helper
  const guest = await createGuestUser();
  const rejected = await updateHqManagedUser(guest.id, { tagline: 'nope' }, 'test-actor');
  record('updateHqManagedUser refuses non-HQ-managed target', rejected === null);

  // 8. Persistence — flush and verify read-back via bundle
  await __unsafe_persistSoon();
  await new Promise((r) => setTimeout(r, 120));
  const bundle = await getHqAccountBundle(target.id);
  record(
    'bundle fetch returns user + products + posts + convs',
    !!bundle && bundle.user.id === target.id,
  );
  record(
    'conversation summary includes the just-created convo',
    !!bundle?.conversationSummaries.some((s) => s.conversation.id === convo.id),
  );

  // 9. Store contents on disk — check counters stabilise
  const s = await __unsafe_loadStore();
  const flagged = Object.values(s.users).filter(
    (u) => u.managedByHq === true && u.accountOwner === 'hq',
  ).length;
  record(
    `store users managedByHq count = ${HQ_SEED_TOTAL_COUNT}`,
    flagged === HQ_SEED_TOTAL_COUNT,
    `actual=${flagged}`,
  );
}

run()
  .then(() => {
    const pass = results.filter((r) => r.ok).length;
    const fail = results.filter((r) => !r.ok).length;
    for (const r of results) {
      const tag = r.ok ? '[OK]  ' : '[FAIL]';
      // eslint-disable-next-line no-console
      console.log(`${tag} ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
    }
    // eslint-disable-next-line no-console
    console.log(`\nresults: ${pass} pass / ${fail} fail (of ${results.length})`);
    process.exit(fail === 0 ? 0 : 1);
  })
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error('[hq-verify] crashed', err);
    process.exit(1);
  });
