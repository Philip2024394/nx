import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrastTierForLuminance, resolveBackground } from './resolve.ts';
import type { LibraryBackground } from './types.ts';

function fakePage(bg: Partial<{ kind: 'none' | 'library' | 'upload'; ref: string | null; positionX: number; positionY: number }> | null) {
  if (bg === null) return { background: undefined };
  return {
    background: {
      kind: (bg.kind ?? 'none') as 'none' | 'library' | 'upload',
      ref: bg.ref ?? null,
      positionX: bg.positionX ?? 50,
      positionY: bg.positionY ?? 50,
    },
  };
}

const confirmedRow: LibraryBackground = {
  id: 'test-confirmed',
  name: 'Confirmed',
  category: 'nature',
  thumb: '/t.png',
  full: '/f.png',
  source: { originalFilename: 'f.png', originalBucket: 'library', sourceRelPath: 'x', sha256: 'a'.repeat(64) },
  licence: 'nex-licensed',
  avgLuminance: 0.5,
};

const pendingRow: LibraryBackground = {
  ...confirmedRow,
  id: 'test-pending',
  licence: 'pending',
};

const darkRow: LibraryBackground = { ...confirmedRow, id: 'dark', avgLuminance: 0.1 };
const brightRow: LibraryBackground = { ...confirmedRow, id: 'bright', avgLuminance: 0.9 };
const unknownLumRow: LibraryBackground = { ...confirmedRow, id: 'unk', avgLuminance: null };

function makeLookup(rows: LibraryBackground[]) {
  const by = new Map(rows.map(r => [r.id, r]));
  return (id: string) => by.get(id) ?? null;
}

test('kind=none → palette fallback (empty style)', () => {
  const r = resolveBackground(fakePage({ kind: 'none' }));
  assert.equal(r.usedPaletteFallback, true);
  assert.deepEqual(r.style, {});
});

test('missing background field → palette fallback (legacy page safety)', () => {
  const r = resolveBackground(fakePage(null));
  assert.equal(r.usedPaletteFallback, true);
});

test('library kind + unknown ref → palette fallback', () => {
  const r = resolveBackground(fakePage({ kind: 'library', ref: 'does-not-exist' }), {
    libraryLookup: makeLookup([confirmedRow]),
  });
  assert.equal(r.usedPaletteFallback, true);
});

test('library kind + pending row → palette fallback (never leak pending)', () => {
  const r = resolveBackground(fakePage({ kind: 'library', ref: pendingRow.id }), {
    libraryLookup: makeLookup([pendingRow]),
  });
  assert.equal(r.usedPaletteFallback, true);
});

test('library kind + pending row + allowPendingPreview → renders image (owner preview path)', () => {
  const r = resolveBackground(
    fakePage({ kind: 'library', ref: pendingRow.id, positionX: 25, positionY: 75 }),
    { libraryLookup: makeLookup([pendingRow]), allowPendingPreview: true },
  );
  assert.equal(r.usedPaletteFallback, false);
  assert.equal(r.style.backgroundImage, 'url("/f.png")');
  assert.equal(r.style.backgroundPosition, '25% 75%');
});

test('library kind + pending row + allowPendingPreview=false (default) stays guarded', () => {
  const r = resolveBackground(
    fakePage({ kind: 'library', ref: pendingRow.id }),
    { libraryLookup: makeLookup([pendingRow]) },
  );
  assert.equal(r.usedPaletteFallback, true);
});

test('library kind + confirmed row → background image css', () => {
  const r = resolveBackground(
    fakePage({ kind: 'library', ref: confirmedRow.id, positionX: 30, positionY: 70 }),
    { libraryLookup: makeLookup([confirmedRow]) },
  );
  assert.equal(r.usedPaletteFallback, false);
  assert.equal(r.style.backgroundImage, 'url("/f.png")');
  assert.equal(r.style.backgroundPosition, '30% 70%');
  assert.equal(r.style.backgroundSize, 'cover');
  assert.equal(r.style.backgroundRepeat, 'no-repeat');
});

test('upload kind without resolver → palette fallback', () => {
  const r = resolveBackground(fakePage({ kind: 'upload', ref: 'up_123' }));
  assert.equal(r.usedPaletteFallback, true);
});

test('upload kind with resolver returning null → palette fallback', () => {
  const r = resolveBackground(fakePage({ kind: 'upload', ref: 'up_123' }), {
    uploadResolver: () => null,
  });
  assert.equal(r.usedPaletteFallback, true);
});

test('upload kind with resolver → background image', () => {
  const r = resolveBackground(fakePage({ kind: 'upload', ref: 'up_123', positionX: 10, positionY: 20 }), {
    uploadResolver: () => 'https://cdn.example/sign/up_123.webp',
  });
  assert.equal(r.usedPaletteFallback, false);
  assert.equal(r.style.backgroundImage, 'url("https://cdn.example/sign/up_123.webp")');
  assert.equal(r.style.backgroundPosition, '10% 20%');
});

test('position clamp: < 0 → 0, > 100 → 100, NaN → 50', () => {
  const r1 = resolveBackground(fakePage({ kind: 'library', ref: confirmedRow.id, positionX: -5, positionY: 200 }), {
    libraryLookup: makeLookup([confirmedRow]),
  });
  assert.equal(r1.style.backgroundPosition, '0% 100%');
  const r2 = resolveBackground(fakePage({ kind: 'library', ref: confirmedRow.id, positionX: Number.NaN, positionY: Number.NaN }), {
    libraryLookup: makeLookup([confirmedRow]),
  });
  assert.equal(r2.style.backgroundPosition, '50% 50%');
});

test('contrast tier: dark image → no scrim, white text wins', () => {
  const t = contrastTierForLuminance(0.1);
  assert.equal(t.scrimClass, '');
  assert.equal(t.buttonAdaptClass, '');
});

test('contrast tier: bright image → light scrim', () => {
  const t = contrastTierForLuminance(0.9);
  assert.equal(t.scrimClass, 'bg-black/20');
});

test('contrast tier: mid-tone → medium scrim + button adapt', () => {
  const t = contrastTierForLuminance(0.5);
  assert.equal(t.scrimClass, 'bg-black/30');
  assert.ok(t.buttonAdaptClass.length > 0);
});

test('contrast tier: unknown luminance → defensive medium', () => {
  const t = contrastTierForLuminance(null);
  assert.equal(t.scrimClass, 'bg-black/30');
});

test('resolveBackground applies the contrast tier picked by luminance', () => {
  const rDark = resolveBackground(fakePage({ kind: 'library', ref: darkRow.id }), {
    libraryLookup: makeLookup([darkRow]),
  });
  assert.equal(rDark.scrimClass, '');
  const rBright = resolveBackground(fakePage({ kind: 'library', ref: brightRow.id }), {
    libraryLookup: makeLookup([brightRow]),
  });
  assert.equal(rBright.scrimClass, 'bg-black/20');
  const rUnk = resolveBackground(fakePage({ kind: 'library', ref: unknownLumRow.id }), {
    libraryLookup: makeLookup([unknownLumRow]),
  });
  assert.equal(rUnk.scrimClass, 'bg-black/30');
});

/* ------------------------------------------------------------------ *
 * video-upload kind — Pro-tier video backgrounds (owner directive 2026-12-28).
 * ------------------------------------------------------------------ */

test('kind=video-upload resolves with videoUrl + posterUrl when both available', () => {
  const r = resolveBackground(
    { background: { kind: 'video-upload', ref: 'vid-1', positionX: 50, positionY: 50, posterRef: 'post-1' } },
    {
      videoResolver: (ref) => ref === 'vid-1' ? { url: 'blob:vid-1', mime: 'video/mp4' } : null,
      uploadResolver: (ref) => ref === 'post-1' ? 'blob:post-1' : null,
    },
  );
  assert.equal(r.usedPaletteFallback, false);
  assert.equal(r.videoUrl, 'blob:vid-1');
  assert.equal(r.videoMime, 'video/mp4');
  assert.equal(r.posterUrl, 'blob:post-1');
  assert.equal(r.style.backgroundImage, 'url("blob:post-1")');
});

test('kind=video-upload with no videoResolver falls back to poster-only (reduced-motion / lapsed Pro)', () => {
  const r = resolveBackground(
    { background: { kind: 'video-upload', ref: 'vid-1', positionX: 50, positionY: 50, posterRef: 'post-1' } },
    {
      // no videoResolver
      uploadResolver: (ref) => ref === 'post-1' ? 'blob:post-1' : null,
    },
  );
  assert.equal(r.usedPaletteFallback, false);
  assert.equal(r.videoUrl, undefined);
  assert.equal(r.style.backgroundImage, 'url("blob:post-1")');
});

test('kind=video-upload with no video and no poster → palette fallback', () => {
  const r = resolveBackground(
    { background: { kind: 'video-upload', ref: 'vid-1', positionX: 50, positionY: 50 } },
    {},
  );
  assert.equal(r.usedPaletteFallback, true);
});

test('kind=video-upload uses defensive medium-contrast scrim', () => {
  const r = resolveBackground(
    { background: { kind: 'video-upload', ref: 'vid-1', positionX: 50, positionY: 50, posterRef: 'post-1' } },
    {
      videoResolver: () => ({ url: 'blob:vid-1', mime: 'video/webm' }),
      uploadResolver: () => 'blob:post-1',
    },
  );
  assert.equal(r.scrimClass, 'bg-black/30');
  assert.equal(r.buttonAdaptClass, 'ring-1 ring-white/20');
});
