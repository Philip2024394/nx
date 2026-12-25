import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LIBRARY_BACKGROUNDS,
  catalogueLicenceCounts,
  getLibraryBackground,
  publicCatalogue,
  ownerPreviewCatalogue,
  backgroundsForCollection,
  BACKGROUND_COLLECTIONS,
} from './catalogue.ts';

test('catalogue has at least the expected minimum curated rows', () => {
  // Owner shortlist is 70 library + 10 ireland + 5 wallpapers = 85; the
  // exact number may change after visual review, but we never want the
  // catalogue to accidentally go empty.
  assert.ok(LIBRARY_BACKGROUNDS.length >= 50, `expected >=50 rows, got ${LIBRARY_BACKGROUNDS.length}`);
});

test('every catalogue row carries provenance + licence status', () => {
  for (const b of LIBRARY_BACKGROUNDS) {
    assert.equal(typeof b.id, 'string');
    assert.ok(b.id.length > 0, 'id must be non-empty');
    assert.equal(typeof b.source.originalFilename, 'string');
    assert.equal(typeof b.source.sha256, 'string');
    assert.equal(b.source.sha256.length, 64, 'sha256 must be 64 hex chars');
    assert.ok(['nex-owned', 'nex-licensed', 'pending'].includes(b.licence));
  }
});

test('catalogue ids are unique', () => {
  const seen = new Set<string>();
  for (const b of LIBRARY_BACKGROUNDS) {
    assert.ok(!seen.has(b.id), `duplicate id: ${b.id}`);
    seen.add(b.id);
  }
});

test('publicCatalogue filters out pending-licence rows', () => {
  const pub = publicCatalogue();
  const counts = catalogueLicenceCounts();
  // All current rows ship pending until the owner confirms licence; the
  // public catalogue must therefore be empty right now.
  assert.equal(
    pub.length,
    counts['nex-owned'] + counts['nex-licensed'],
    'public catalogue must equal confirmed licence counts',
  );
  // Guard rail that will bite if someone bypasses the filter.
  for (const p of pub) {
    const row = getLibraryBackground(p.id);
    assert.ok(row, `public row ${p.id} must resolve`);
    assert.notEqual(row!.licence, 'pending', `public catalogue leaked pending row: ${p.id}`);
  }
});

test('public catalogue strips provenance + licence fields', () => {
  const pub = publicCatalogue();
  for (const p of pub) {
    assert.equal((p as unknown as { source?: unknown }).source, undefined);
    assert.equal((p as unknown as { licence?: unknown }).licence, undefined);
  }
});

test('getLibraryBackground returns null for unknown ids', () => {
  assert.equal(getLibraryBackground('does-not-exist'), null);
});

test('today, no row ships with confirmed licence — all pending', () => {
  // The owner has NOT yet confirmed licensing. This test deliberately
  // fails if someone flips a licence without the owner's authorisation.
  // When the owner authorises specific slugs, update this test to match.
  const counts = catalogueLicenceCounts();
  assert.equal(counts['nex-owned'], 0, 'no row may be nex-owned without owner authorisation');
  assert.equal(counts['nex-licensed'], 0, 'no row may be nex-licensed without owner authorisation');
  assert.ok(counts.pending > 0);
});

/* ---- ownerPreviewCatalogue + collections ---- */

test('ownerPreviewCatalogue returns every catalogue row (pending included)', () => {
  const preview = ownerPreviewCatalogue();
  assert.equal(preview.length, LIBRARY_BACKGROUNDS.length);
  // Must NEVER leak provenance / licence through the preview shape either.
  for (const p of preview) {
    assert.equal((p as unknown as { source?: unknown }).source, undefined);
    assert.equal((p as unknown as { licence?: unknown }).licence, undefined);
  }
});

test('ownerPreviewCatalogue does not mutate publicCatalogue filtering', () => {
  const before = publicCatalogue().length;
  ownerPreviewCatalogue(); // no side effect
  const after = publicCatalogue().length;
  assert.equal(before, after, 'calling the preview catalogue must not change the public filter');
});

test('BACKGROUND_COLLECTIONS exposes the 10 owner-requested options in order', () => {
  const ids = BACKGROUND_COLLECTIONS.map((c) => c.id);
  assert.deepEqual(ids, [
    'all', 'nature', 'city', 'abstract', 'lifestyle', 'business',
    'seasonal', 'ireland', 'wallpapers', 'uploads',
  ]);
});

test('backgroundsForCollection("all") returns every row via strip', () => {
  const all = backgroundsForCollection('all');
  assert.equal(all.length, LIBRARY_BACKGROUNDS.length);
});

test('backgroundsForCollection("uploads") is always empty (UI lists ledger rows)', () => {
  assert.deepEqual(backgroundsForCollection('uploads'), []);
});

test('backgroundsForCollection filters ireland/wallpapers by source bucket', () => {
  const ireland = backgroundsForCollection('ireland');
  const wall    = backgroundsForCollection('wallpapers');
  // Every row in those slices must actually come from that bucket.
  for (const r of ireland) {
    const raw = getLibraryBackground(r.id);
    assert.ok(raw && raw.source.originalBucket === 'ireland', `${r.id} not from ireland`);
  }
  for (const r of wall) {
    const raw = getLibraryBackground(r.id);
    assert.ok(raw && raw.source.originalBucket === 'wallpapers', `${r.id} not from wallpapers`);
  }
  assert.ok(ireland.length > 0, 'ireland bucket must have at least one row');
  assert.ok(wall.length > 0,    'wallpapers bucket must have at least one row');
});

test('backgroundsForCollection matches semantic categories regardless of source bucket', () => {
  // By design, a wallpapers-bucket row tagged `business` shows up under
  // BOTH "Business" and "Wallpapers". The filter is category-based for
  // semantic collections.
  for (const cat of ['nature', 'city', 'abstract', 'lifestyle', 'business', 'seasonal'] as const) {
    const slice = backgroundsForCollection(cat);
    for (const r of slice) {
      const raw = getLibraryBackground(r.id);
      assert.ok(raw, `${r.id} unknown`);
      assert.equal(raw!.category, cat);
    }
  }
});

test('ireland + wallpapers bucket slices are disjoint from each other', () => {
  const ireland = new Set(backgroundsForCollection('ireland').map((b) => b.id));
  const wall    = new Set(backgroundsForCollection('wallpapers').map((b) => b.id));
  for (const id of ireland) assert.ok(!wall.has(id), `${id} in both ireland and wallpapers`);
});
