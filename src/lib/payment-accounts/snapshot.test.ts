/**
 * Payment Cards — snapshot-discipline unit tests.
 *
 * Owner directive sealed 2026-12-30: editing or soft-deleting a saved
 * PaymentAccount MUST NOT mutate any chat card already written. These
 * tests exercise the store module directly (same functions the API
 * routes will call in Workstreams A.3 / A.4) and assert on the stored
 * message row after the mutation.
 *
 * Fixture style mirrors `src/lib/data/store-reset.test.ts` — chdir into
 * a scratch temp dir before any store import so the module's
 * cwd-based DATA_FILE resolves inside the test's sandbox and never
 * touches the dev repo.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ORIGINAL_CWD = process.cwd();
let tmp = '';
type StoreModule = typeof import('../data/store.ts');
let store: StoreModule;

before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nx-paymentcards-'));
  fs.mkdirSync(path.join(tmp, 'data'), { recursive: true });
  process.chdir(tmp);
  store = await import('../data/store.ts');
});

after(() => {
  process.chdir(ORIGINAL_CWD);
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch {
    /* best effort */
  }
});

async function seedPair() {
  const seller = await store.createGuestUserForSid('sid-seller-' + Math.random());
  const customer = await store.createGuestUserForSid('sid-customer-' + Math.random());
  const convo = await store.findOrCreateConversation(seller.id, customer.id, 'hi');
  return { seller, customer, convo };
}

async function seedAccount(ownerUserId: string) {
  return store.createPaymentAccount({
    ownerUserId,
    label: 'Monzo GBP',
    currency: 'GBP',
    countryIso: 'GB',
    holderName: 'Jane Seller',
    bankName: 'Monzo',
    accountDetails: {
      sortCode: '04-00-04',
      accountNumber: '12345678',
    },
    qrAssetId: null,
    isDefaultForCurrency: true,
  });
}

// ---------------------------------------------------------------------------
// 1. Snapshot is a deep copy — editing the saved account later does not
//    mutate the payload on a previously-sent chat card.
// ---------------------------------------------------------------------------
test('editing a PaymentAccount does not mutate a previously-sent card payload', async () => {
  const { seller, convo } = await seedPair();
  const account = await seedAccount(seller.id);

  const sent = await store.sendPaymentCardMessage({
    conversationId: convo.id,
    senderUserId: seller.id,
    paymentAccountId: account.id,
  });
  assert.ok(sent, 'card send must succeed when account + convo are valid');
  assert.equal(sent!.kind, 'payment_card_v1');
  assert.ok(sent!.paymentCardPayload, 'payload must be present');
  assert.equal(sent!.paymentCardPayload!.bankName, 'Monzo');
  assert.equal(sent!.paymentCardPayload!.accountDetails.sortCode, '04-00-04');

  // Edit the saved account AFTER send.
  const updated = await store.updatePaymentAccount(account.id, {
    bankName: 'Starling',
    accountDetails: {
      sortCode: '60-83-71',
      accountNumber: '87654321',
    },
  });
  assert.ok(updated);
  assert.equal(updated!.bankName, 'Starling');

  // The stored message's payload MUST still reflect the original snapshot.
  const messageAfter = (await store.listMessages(convo.id)).find(
    (m) => m.id === sent!.id,
  );
  assert.ok(messageAfter, 'sent message must still be in the conversation');
  assert.equal(messageAfter!.paymentCardPayload!.bankName, 'Monzo');
  assert.equal(
    messageAfter!.paymentCardPayload!.accountDetails.sortCode,
    '04-00-04',
    'sealed snapshot discipline: edits to the saved account MUST NOT retroactively alter a delivered chat card',
  );
});

// ---------------------------------------------------------------------------
// 2. Soft-deleting the saved account does not remove or mutate the snapshot.
// ---------------------------------------------------------------------------
test('soft-deleting a PaymentAccount leaves the sent card payload intact', async () => {
  const { seller, convo } = await seedPair();
  const account = await seedAccount(seller.id);

  const sent = await store.sendPaymentCardMessage({
    conversationId: convo.id,
    senderUserId: seller.id,
    paymentAccountId: account.id,
  });
  assert.ok(sent);

  const ok = await store.softDeletePaymentAccount(account.id);
  assert.equal(ok, true);

  const list = await store.listPaymentAccountsByOwner(seller.id);
  assert.equal(list.length, 0, 'soft-deleted account must disappear from the owner list');

  const message = (await store.listMessages(convo.id)).find(
    (m) => m.id === sent!.id,
  );
  assert.ok(message, 'sent message must survive account soft-delete');
  assert.equal(message!.kind, 'payment_card_v1');
  assert.equal(message!.paymentCardPayload!.bankName, 'Monzo');
});

// ---------------------------------------------------------------------------
// 3. Server-enforced 72h expiry — cardExpiresAt stamped at send time and
//    readPaymentCardPayload masks the payload once expired.
// ---------------------------------------------------------------------------
test('cardExpiresAt is ~72h after createdAt and reader masks after expiry', async () => {
  const { seller, convo } = await seedPair();
  const account = await seedAccount(seller.id);

  const sent = await store.sendPaymentCardMessage({
    conversationId: convo.id,
    senderUserId: seller.id,
    paymentAccountId: account.id,
  });
  assert.ok(sent);
  const created = new Date(sent!.createdAt).getTime();
  const expires = new Date(sent!.cardExpiresAt!).getTime();
  assert.equal(
    expires - created,
    store.PAYMENT_CARD_EXPIRY_MS,
    'cardExpiresAt must be exactly 72h after createdAt',
  );

  // Reader returns the payload while within the window.
  const fresh = store.readPaymentCardPayload(sent!, sent!.createdAt);
  assert.ok(fresh, 'reader returns the payload inside the 72h window');

  // Reader returns null once expired.
  const afterExpiry = new Date(expires + 1000).toISOString();
  const masked = store.readPaymentCardPayload(sent!, afterExpiry);
  assert.equal(masked, null, 'reader MUST return null once expired — server-enforced');
});

// ---------------------------------------------------------------------------
// 4. Authorisation: a non-owner cannot send the account as a card.
// ---------------------------------------------------------------------------
test('sendPaymentCardMessage refuses when sender does not own the account', async () => {
  const { seller, customer, convo } = await seedPair();
  const account = await seedAccount(seller.id);

  const attempt = await store.sendPaymentCardMessage({
    conversationId: convo.id,
    senderUserId: customer.id,
    paymentAccountId: account.id,
  });
  assert.equal(attempt, null, 'only the account owner may send it as a card');
});

// ---------------------------------------------------------------------------
// 5. Default-per-currency invariant — creating a second default demotes
//    the previous one.
// ---------------------------------------------------------------------------
test('only one isDefaultForCurrency row per (owner, currency) survives', async () => {
  const { seller } = await seedPair();
  const first = await seedAccount(seller.id);
  assert.equal(first.isDefaultForCurrency, true);

  const second = await store.createPaymentAccount({
    ownerUserId: seller.id,
    label: 'Second GBP',
    currency: 'GBP',
    countryIso: 'GB',
    holderName: 'Jane Seller',
    bankName: 'Barclays',
    accountDetails: { sortCode: '20-00-00', accountNumber: '11112222' },
    qrAssetId: null,
    isDefaultForCurrency: true,
  });

  const list = await store.listPaymentAccountsByOwner(seller.id);
  const gbpDefaults = list.filter(
    (a) => a.currency === 'GBP' && a.isDefaultForCurrency,
  );
  assert.equal(gbpDefaults.length, 1, 'exactly one GBP default must remain');
  assert.equal(gbpDefaults[0]!.id, second.id, 'the newer account is the default');
});
