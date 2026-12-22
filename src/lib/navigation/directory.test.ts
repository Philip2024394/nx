import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIRECTORY_CATEGORIES,
  DIRECTORY_CATEGORY_IDS,
  getDirectoryCategory,
  visibleCategoriesFor,
  type DirectoryCategoryId,
} from './directory.ts';

test('every expected category id is present', () => {
  const expected: DirectoryCategoryId[] = [
    'chat', 'profile', 'shop', 'status', 'vault',
    'translate', 'packages', 'settings', 'help',
  ];
  for (const id of expected) {
    assert.ok(DIRECTORY_CATEGORY_IDS.includes(id), `missing category: ${id}`);
  }
});

test('every category has at least one sub-section', () => {
  for (const c of DIRECTORY_CATEGORIES) {
    assert.ok(c.subsections.length > 0, `${c.id} has no sub-sections`);
  }
});

test('every route target starts with a slash', () => {
  for (const c of DIRECTORY_CATEGORIES) {
    for (const s of c.subsections) {
      if (s.target.kind === 'route') {
        assert.match(s.target.href, /^\//, `${c.id}/${s.id} must start with /`);
      }
    }
  }
});

test('getDirectoryCategory returns null for unknown ids', () => {
  assert.equal(getDirectoryCategory('nope'), null);
  assert.equal(getDirectoryCategory(''), null);
  assert.equal(getDirectoryCategory(null), null);
  assert.equal(getDirectoryCategory(42), null);
});

test('getDirectoryCategory returns the matching entry', () => {
  assert.equal(getDirectoryCategory('shop')?.id, 'shop');
  assert.equal(getDirectoryCategory('help')?.id, 'help');
});

test('visibleCategoriesFor hides Vault for accounts without the vault cap', () => {
  const free = visibleCategoriesFor((cap) => cap === 'claimed');
  assert.equal(free.find((c) => c.id === 'vault'), undefined);
  // Other categories remain visible.
  assert.ok(free.find((c) => c.id === 'shop'));
  assert.ok(free.find((c) => c.id === 'help'));
});

test('visibleCategoriesFor shows Vault when the vault cap is present', () => {
  const bus = visibleCategoriesFor((cap) => cap === 'claimed' || cap === 'vault');
  const vault = bus.find((c) => c.id === 'vault');
  assert.ok(vault, 'Vault must be visible for business accounts');
  assert.equal(vault?.subsections.length, 1);
});

test('visibleCategoriesFor drops categories whose subs are all gated away', () => {
  // A predicate that denies everything still keeps categories with
  // ungated subs — but any category whose subs all require a denied
  // cap should disappear entirely.
  const none = visibleCategoriesFor(() => false);
  // Vault is gated at the category level → absent.
  assert.equal(none.find((c) => c.id === 'vault'), undefined);
  // Shop is not gated → present.
  assert.ok(none.find((c) => c.id === 'shop'));
});
