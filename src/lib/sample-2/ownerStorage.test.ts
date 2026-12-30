/**
 * Sample 2 — owner profile store tests (Slice A).
 *
 * Uses Node's built-in test runner. The store normally reaches for
 * `window.localStorage`, but every public write accepts a `storage`
 * option so we can swap in a Map-backed mock here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE2_OWNER_KEY,
  SAMPLE2_OWNER_LIMITS,
  SAMPLE2_OWNER_SCHEMA_VERSION,
  clearSample2Owner,
  readSample2OwnerRaw,
  saveSample2Owner,
  slugifySample2Owner,
  validateSample2OwnerInput,
  type Sample2OwnerProfileInput,
} from './ownerStorage.ts';

/** Minimal in-memory Storage implementation matching the parts we use. */
function makeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length(): number {
      return map.size;
    },
    clear(): void {
      map.clear();
    },
    getItem(key: string): string | null {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    key(index: number): string | null {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string): void {
      map.delete(key);
    },
    setItem(key: string, value: string): void {
      map.set(key, value);
    },
  };
}

function baseInput(overrides: Partial<Sample2OwnerProfileInput> = {}): Sample2OwnerProfileInput {
  return {
    businessName: 'Scaffolders Example Co',
    ownerName: 'Alex Carter',
    email: 'demo@sample.test',
    phone: '+44 20 7946 0000',
    address: {
      street: '1 Demo Street',
      city: 'Sample City',
      country: 'United Kingdom',
    },
    about: 'Demo workwear maker.',
    ...overrides,
  };
}

/* ─── slugifySample2Owner ────────────────────────────────────────── */

test('slugify lowercases and joins non-alphanumeric runs with hyphens', () => {
  assert.equal(slugifySample2Owner('Scaffolders Tool Belts'), 'scaffolders-tool-belts');
  assert.equal(slugifySample2Owner("  Alex's Shop  "), 'alex-s-shop');
});

test('slugify strips diacritics and non-ascii glyphs', () => {
  assert.equal(slugifySample2Owner('Café Rouge'), 'cafe-rouge');
  assert.equal(slugifySample2Owner('东京 Tokyo'), 'tokyo');
});

test('slugify trims leading and trailing separators', () => {
  assert.equal(slugifySample2Owner('---Hello---World---'), 'hello-world');
});

test('slugify clamps to the configured max length', () => {
  const long = 'a'.repeat(SAMPLE2_OWNER_LIMITS.slugMax + 20);
  const s = slugifySample2Owner(long);
  assert.equal(s.length, SAMPLE2_OWNER_LIMITS.slugMax);
});

test('slugify falls back to "sample-owner" when input is empty after normalisation', () => {
  assert.equal(slugifySample2Owner(''), 'sample-owner');
  assert.equal(slugifySample2Owner('   '), 'sample-owner');
  assert.equal(slugifySample2Owner('!!!'), 'sample-owner');
});

/* ─── validateSample2OwnerInput ──────────────────────────────────── */

test('validate: happy path returns no issues', () => {
  assert.deepEqual(validateSample2OwnerInput(baseInput()), []);
});

test('validate: missing mandatory fields reported individually', () => {
  const issues = validateSample2OwnerInput(
    baseInput({ businessName: '', ownerName: '', address: { street: '', city: '', country: '' } }),
  );
  const fields = issues.map((i) => i.field).sort();
  assert.deepEqual(fields, ['address.country', 'businessName', 'ownerName']);
});

test('validate: over-length optional fields reported', () => {
  const issues = validateSample2OwnerInput(
    baseInput({ about: 'x'.repeat(SAMPLE2_OWNER_LIMITS.aboutMax + 1) }),
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0]!.field, 'about');
});

test('validate: slug override must be kebab-case', () => {
  const issues = validateSample2OwnerInput(baseInput({ slug: 'Not A Slug!' }));
  assert.equal(issues.length, 1);
  assert.equal(issues[0]!.field, 'slug');
});

test('validate: empty slug override is ignored (store re-derives)', () => {
  assert.deepEqual(validateSample2OwnerInput(baseInput({ slug: '' })), []);
  assert.deepEqual(validateSample2OwnerInput(baseInput({ slug: '   ' })), []);
});

/* ─── saveSample2Owner ───────────────────────────────────────────── */

test('save: persists a validated profile with timestamps', () => {
  const storage = makeStorage();
  const now = () => 100_000;
  const saved = saveSample2Owner(baseInput(), { storage, now });

  assert.equal(saved.v, SAMPLE2_OWNER_SCHEMA_VERSION);
  assert.equal(saved.businessName, 'Scaffolders Example Co');
  assert.equal(saved.slug, 'scaffolders-example-co');
  assert.equal(saved.createdAt, 100_000);
  assert.equal(saved.updatedAt, 100_000);

  const roundTrip = readSample2OwnerRaw(storage);
  assert.deepEqual(roundTrip, saved);
});

test('save: re-uses the original createdAt on update but bumps updatedAt', () => {
  const storage = makeStorage();
  const first = saveSample2Owner(baseInput(), { storage, now: () => 1_000 });
  const second = saveSample2Owner(
    baseInput({ about: 'Updated blurb.' }),
    { storage, now: () => 9_000 },
  );

  assert.equal(second.createdAt, first.createdAt);
  assert.equal(second.updatedAt, 9_000);
  assert.equal(second.about, 'Updated blurb.');
});

test('save: honours an explicit slug override when valid', () => {
  const storage = makeStorage();
  const saved = saveSample2Owner(baseInput({ slug: 'custom-slug' }), { storage });
  assert.equal(saved.slug, 'custom-slug');
});

test('save: trims whitespace on persisted string fields', () => {
  const storage = makeStorage();
  const saved = saveSample2Owner(
    baseInput({ businessName: '  Spaced Co  ', ownerName: '  Alex  ' }),
    { storage },
  );
  assert.equal(saved.businessName, 'Spaced Co');
  assert.equal(saved.ownerName, 'Alex');
});

test('save: throws with .issues for invalid input and does not write', () => {
  const storage = makeStorage();
  let caught: unknown;
  try {
    saveSample2Owner(baseInput({ businessName: '' }), { storage });
  } catch (e) {
    caught = e;
  }
  assert.ok(caught instanceof Error);
  const issues = (caught as Error & { issues?: unknown }).issues;
  assert.ok(Array.isArray(issues) && issues.length > 0);
  assert.equal(readSample2OwnerRaw(storage), null);
});

/* ─── readSample2OwnerRaw ────────────────────────────────────────── */

test('read: returns null when nothing is stored', () => {
  const storage = makeStorage();
  assert.equal(readSample2OwnerRaw(storage), null);
});

test('read: rejects malformed JSON and objects with the wrong shape', () => {
  const storage = makeStorage();
  storage.setItem(SAMPLE2_OWNER_KEY, '{not-json');
  assert.equal(readSample2OwnerRaw(storage), null);

  storage.setItem(SAMPLE2_OWNER_KEY, JSON.stringify({ unrelated: true }));
  assert.equal(readSample2OwnerRaw(storage), null);

  // Wrong schema version is rejected.
  storage.setItem(
    SAMPLE2_OWNER_KEY,
    JSON.stringify({ ...baseInput(), v: 99, slug: 'x', createdAt: 1, updatedAt: 1 }),
  );
  assert.equal(readSample2OwnerRaw(storage), null);
});

/* ─── clearSample2Owner ─────────────────────────────────────────── */

test('clear: removes a persisted profile', () => {
  const storage = makeStorage();
  saveSample2Owner(baseInput(), { storage });
  assert.ok(readSample2OwnerRaw(storage) !== null);
  clearSample2Owner({ storage });
  assert.equal(readSample2OwnerRaw(storage), null);
});

test('clear: no-op when nothing stored', () => {
  const storage = makeStorage();
  assert.doesNotThrow(() => clearSample2Owner({ storage }));
});
