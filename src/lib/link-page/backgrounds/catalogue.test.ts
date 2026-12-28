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
import { BACKGROUND_CATEGORY_REGISTRY } from './categories.ts';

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

test('owner-sealed licence state: every row nex-owned, 0 pending, 0 licensed', () => {
  // Owner directive 2026-12-26 authorised the full on-disk NX library
  // (library/ + ireland/ + wallpapers/ + shop/) under a single
  // nex-owned seal; the regen script at
  // `scripts/link-page-catalogue-regen.ts` is the single writer. The
  // catalogue header comment is the authoritative scope.
  //
  // The invariants under test (preserved across seal updates):
  //   1. Every row is nex-owned. Mixing in pending / nex-licensed rows
  //      without a separate written authorisation is forbidden.
  //   2. The nex-owned total matches the total catalogue length — no
  //      row can hide outside the licence census.
  //   3. There is at least one row. A zero-row catalogue would mean the
  //      regen deleted the on-disk content; the test must notice.
  const counts = catalogueLicenceCounts();
  const total = counts['nex-owned'] + counts['nex-licensed'] + counts.pending;
  assert.equal(counts['nex-licensed'], 0, 'no row may be nex-licensed without a separate owner authorisation');
  assert.equal(counts.pending, 0, 'no pending rows permitted under current seal');
  assert.equal(counts['nex-owned'], total, 'every catalogue row must be sealed as nex-owned');
  assert.ok(counts['nex-owned'] > 0, 'catalogue must contain at least one sealed row');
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

test('BACKGROUND_COLLECTIONS layout: pseudos frame the registry in order', () => {
  // The dropdown is `['all', 'colors', ...registry by order, 'uploads']`.
  // We test the SHAPE — pseudos at head/tail, registry items in order —
  // rather than a hard-coded ids list, so onboarding a new NX vertical
  // (a new registry entry) does not break this test.
  const ids = BACKGROUND_COLLECTIONS.map((c) => c.id);
  assert.equal(ids[0], 'all', 'first entry must be All');
  assert.equal(ids[1], 'colors', 'second entry must be Solid colours');
  assert.equal(ids[ids.length - 1], 'uploads', 'last entry must be My Uploads');

  const registry = [...BACKGROUND_CATEGORY_REGISTRY].sort((a, b) => a.order - b.order);
  const expectedRegistryIds = registry.map((c) => c.id);
  const actualRegistryIds = ids.slice(2, -1);
  assert.deepEqual(
    actualRegistryIds,
    expectedRegistryIds,
    'middle entries must mirror BACKGROUND_CATEGORY_REGISTRY in sort order',
  );

  // Legacy 2026-12-26 owner directive invariants still hold: the core
  // semantic verticals must all be present, even as the registry grows.
  const core = ['nature', 'city', 'abstract', 'lifestyle', 'business', 'seasonal'];
  for (const c of core) {
    assert.ok(ids.includes(c), `core category '${c}' missing from BACKGROUND_COLLECTIONS`);
  }
  // Structural buckets ireland + wallpapers retained for backwards compat.
  assert.ok(ids.includes('ireland'));
  assert.ok(ids.includes('wallpapers'));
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
  // By design, semantic collections match EITHER the row's primary
  // `category` OR an entry in its `tags` list. This lets a wallpapers-
  // bucket row tagged `business` appear under both "Business" and
  // "Wallpapers". We assert the stronger property: every returned row
  // actually earns its spot via one of those two paths — nothing
  // unrelated leaks in.
  for (const cat of ['nature', 'city', 'abstract', 'lifestyle', 'business', 'seasonal'] as const) {
    const slice = backgroundsForCollection(cat);
    for (const r of slice) {
      const raw = getLibraryBackground(r.id);
      assert.ok(raw, `${r.id} unknown`);
      const matchesPrimary = raw!.category === cat;
      const matchesTag = (raw!.tags ?? []).includes(cat);
      assert.ok(
        matchesPrimary || matchesTag,
        `${r.id}: in '${cat}' slice but neither category nor tags match (category='${raw!.category}', tags=${JSON.stringify(raw!.tags ?? [])})`,
      );
    }
  }
});

test('ireland + wallpapers bucket slices are disjoint from each other', () => {
  const ireland = new Set(backgroundsForCollection('ireland').map((b) => b.id));
  const wall    = new Set(backgroundsForCollection('wallpapers').map((b) => b.id));
  for (const id of ireland) assert.ok(!wall.has(id), `${id} in both ireland and wallpapers`);
});
