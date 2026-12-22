import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { NexUser } from '../types.ts';
import {
  acceptsEnquiries,
  canViewProfile,
  firstMessageBlockReason,
  isShopEnabled,
  isStatusEnabled,
  profileVisibilityOf,
} from './preferences.ts';

type Prefs = Pick<NexUser, 'shopEnabled' | 'statusEnabled' | 'acceptsEnquiries' | 'profileVisibility'>;

const absent: Prefs = {};
const allOff: Prefs = {
  shopEnabled: false,
  statusEnabled: false,
  acceptsEnquiries: false,
  profileVisibility: 'hidden',
};

test('isShopEnabled: absent is true (default preserves behaviour)', () => {
  assert.equal(isShopEnabled(absent), true);
  assert.equal(isShopEnabled(null), true);
  assert.equal(isShopEnabled(undefined), true);
});

test('isShopEnabled: explicit false is false', () => {
  assert.equal(isShopEnabled({ shopEnabled: false }), false);
});

test('isStatusEnabled: absent is true, false is false', () => {
  assert.equal(isStatusEnabled(absent), true);
  assert.equal(isStatusEnabled({ statusEnabled: false }), false);
});

test('acceptsEnquiries: absent is true, false is false', () => {
  assert.equal(acceptsEnquiries(absent), true);
  assert.equal(acceptsEnquiries({ acceptsEnquiries: false }), false);
});

test('profileVisibilityOf: absent / invalid collapses to public', () => {
  assert.equal(profileVisibilityOf(absent), 'public');
  // @ts-expect-error — force an invalid value to test the fallback
  assert.equal(profileVisibilityOf({ profileVisibility: 'bogus' }), 'public');
});

test('profileVisibilityOf: contacts and hidden are preserved', () => {
  assert.equal(profileVisibilityOf({ profileVisibility: 'contacts' }), 'contacts');
  assert.equal(profileVisibilityOf({ profileVisibility: 'hidden' }), 'hidden');
});

test('canViewProfile: owner always sees own profile, even when hidden', () => {
  assert.equal(
    canViewProfile({ owner: allOff, viewerIsOwner: true, isAcceptedContact: false }),
    true,
  );
});

test('canViewProfile: public is viewable by anyone', () => {
  assert.equal(
    canViewProfile({ owner: { profileVisibility: 'public' }, viewerIsOwner: false, isAcceptedContact: false }),
    true,
  );
});

test('canViewProfile: contacts requires accepted-contact flag', () => {
  assert.equal(
    canViewProfile({ owner: { profileVisibility: 'contacts' }, viewerIsOwner: false, isAcceptedContact: false }),
    false,
  );
  assert.equal(
    canViewProfile({ owner: { profileVisibility: 'contacts' }, viewerIsOwner: false, isAcceptedContact: true }),
    true,
  );
});

test('canViewProfile: hidden blocks everyone but the owner', () => {
  assert.equal(
    canViewProfile({ owner: { profileVisibility: 'hidden' }, viewerIsOwner: false, isAcceptedContact: true }),
    false,
  );
});

test('firstMessageBlockReason: default user allows new messages', () => {
  assert.equal(
    firstMessageBlockReason({ owner: absent, viewerIsAcceptedContact: false }),
    null,
  );
});

test('firstMessageBlockReason: shop_disabled wins first', () => {
  assert.equal(
    firstMessageBlockReason({
      owner: { shopEnabled: false, acceptsEnquiries: false, profileVisibility: 'hidden' },
      viewerIsAcceptedContact: false,
    }),
    'shop_disabled',
  );
});

test('firstMessageBlockReason: enquiries_closed next when shop is on', () => {
  assert.equal(
    firstMessageBlockReason({
      owner: { acceptsEnquiries: false, profileVisibility: 'hidden' },
      viewerIsAcceptedContact: false,
    }),
    'enquiries_closed',
  );
});

test('firstMessageBlockReason: profile_hidden when visibility hides visitor', () => {
  assert.equal(
    firstMessageBlockReason({
      owner: { profileVisibility: 'hidden' },
      viewerIsAcceptedContact: false,
    }),
    'profile_hidden',
  );
  assert.equal(
    firstMessageBlockReason({
      owner: { profileVisibility: 'contacts' },
      viewerIsAcceptedContact: false,
    }),
    'profile_hidden',
  );
});

test('firstMessageBlockReason: contacts audience accepts an accepted contact', () => {
  assert.equal(
    firstMessageBlockReason({
      owner: { profileVisibility: 'contacts' },
      viewerIsAcceptedContact: true,
    }),
    null,
  );
});
