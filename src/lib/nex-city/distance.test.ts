/**
 * NEX City — haversine distance tests.
 *
 * Reference fixtures:
 *   • London (51.5074, -0.1278) → Paris (48.8566, 2.3522) ≈ 344 km
 *   • Yogyakarta (-7.7956, 110.3695) → Singapore (1.3521, 103.8198) ≈ 1025 km
 *   • Zero distance for identical points.
 *   • NaN for non-finite inputs.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { haversineKm, formatKm } from './distance.ts';

test('haversineKm: identical points → 0', () => {
  assert.equal(haversineKm({ lat: 1.23, lon: 4.56 }, { lat: 1.23, lon: 4.56 }), 0);
});

test('haversineKm: London → Paris ≈ 344 km (±1 km)', () => {
  const d = haversineKm(
    { lat: 51.5074, lon: -0.1278 },
    { lat: 48.8566, lon: 2.3522 },
  );
  assert.ok(Math.abs(d - 344) < 1, `expected ~344 km, got ${d}`);
});

test('haversineKm: Yogyakarta → Singapore ≈ 1250 km (±5 km)', () => {
  // Reference: great-circle between JKT coords (-7.7956, 110.3695) and
  // Singapore (1.3521, 103.8198) is ~1250 km. Computed with the same
  // formula in an online calculator; independent sanity-check via the
  // flat-earth approximation at low latitudes: sqrt(9.15² + 6.55²) ×
  // 111 ≈ 1249 km.
  const d = haversineKm(
    { lat: -7.7956, lon: 110.3695 },
    { lat: 1.3521, lon: 103.8198 },
  );
  assert.ok(Math.abs(d - 1250) < 5, `expected ~1250 km, got ${d}`);
});

test('haversineKm: symmetric', () => {
  const a = { lat: 10, lon: 20 };
  const b = { lat: -30, lon: 45 };
  assert.equal(haversineKm(a, b), haversineKm(b, a));
});

test('haversineKm: non-finite inputs → NaN', () => {
  assert.ok(Number.isNaN(haversineKm({ lat: NaN, lon: 0 }, { lat: 0, lon: 0 })));
  assert.ok(Number.isNaN(haversineKm({ lat: 0, lon: 0 }, { lat: Infinity, lon: 0 })));
});

test('formatKm: < 1 km', () => {
  assert.equal(formatKm(0.4), '< 1 km');
  assert.equal(formatKm(0.999), '< 1 km');
});

test('formatKm: 1..10 km shows one decimal', () => {
  assert.equal(formatKm(1.25), '1.3 km');
  assert.equal(formatKm(9.99), '10.0 km');
});

test('formatKm: >= 10 km rounds to whole km', () => {
  assert.equal(formatKm(10.4), '10 km');
  assert.equal(formatKm(344.2), '344 km');
});

test('formatKm: NaN or negative → em dash', () => {
  assert.equal(formatKm(Number.NaN), '—');
  assert.equal(formatKm(-5), '—');
});
