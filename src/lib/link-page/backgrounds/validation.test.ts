import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateBackgroundChoice } from '../validation.ts';

test('validateBackgroundChoice: null → reset to none/centre', () => {
  const r = validateBackgroundChoice(null);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.value.kind, 'none');
    assert.equal(r.value.ref, null);
    assert.equal(r.value.positionX, 50);
    assert.equal(r.value.positionY, 50);
  }
});

test('validateBackgroundChoice: undefined → reset to none/centre', () => {
  const r = validateBackgroundChoice(undefined);
  assert.equal(r.ok, true);
});

test('validateBackgroundChoice: kind=none ignores ref/position', () => {
  const r = validateBackgroundChoice({ kind: 'none', ref: 'ignored', positionX: 1, positionY: 1 });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.value.ref, null);
    assert.equal(r.value.positionX, 50);
  }
});

test('validateBackgroundChoice: unknown kind rejected', () => {
  const r = validateBackgroundChoice({ kind: 'mystery', ref: 'x', positionX: 50, positionY: 50 });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'background_kind_invalid');
});

test('validateBackgroundChoice: library without ref rejected', () => {
  const r = validateBackgroundChoice({ kind: 'library', positionX: 50, positionY: 50 });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'background_ref_required');
});

test('validateBackgroundChoice: ref with invalid chars rejected', () => {
  const r = validateBackgroundChoice({ kind: 'library', ref: '../etc/passwd', positionX: 50, positionY: 50 });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.reason, 'background_ref_invalid');
});

test('validateBackgroundChoice: position out of range rejected', () => {
  for (const [x, y, reason] of [
    [-1, 50, 'background_position_x_invalid'],
    [101, 50, 'background_position_x_invalid'],
    [50, -5, 'background_position_y_invalid'],
    [50, 200, 'background_position_y_invalid'],
    ['50', 50, 'background_position_x_invalid'],
  ] as const) {
    const r = validateBackgroundChoice({ kind: 'library', ref: 'ok', positionX: x, positionY: y });
    assert.equal(r.ok, false, `expected rejection for x=${x} y=${y}`);
    if (!r.ok) assert.equal(r.reason, reason);
  }
});

test('validateBackgroundChoice: accepts well-formed library choice', () => {
  const r = validateBackgroundChoice({ kind: 'library', ref: 'library-aerial-dream', positionX: 30, positionY: 70 });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.value.kind, 'library');
    assert.equal(r.value.ref, 'library-aerial-dream');
    assert.equal(r.value.positionX, 30);
    assert.equal(r.value.positionY, 70);
  }
});

test('validateBackgroundChoice: accepts well-formed upload choice', () => {
  const r = validateBackgroundChoice({ kind: 'upload', ref: 'up_abc123', positionX: 0, positionY: 100 });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.value.kind, 'upload');
    assert.equal(r.value.ref, 'up_abc123');
  }
});

test('validateBackgroundChoice: boundary positions 0 and 100 accepted', () => {
  const r = validateBackgroundChoice({ kind: 'library', ref: 'ok', positionX: 0, positionY: 100 });
  assert.equal(r.ok, true);
});

test('validateBackgroundChoice: accepts well-formed color (6 lowercase hex)', () => {
  const r = validateBackgroundChoice({ kind: 'color', ref: 'f5f1e8', positionX: 50, positionY: 50 });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.value.kind, 'color');
    assert.equal(r.value.ref, 'f5f1e8');
  }
});

test('validateBackgroundChoice: rejects color with # prefix (would break BG_REF_PATTERN)', () => {
  const r = validateBackgroundChoice({ kind: 'color', ref: '#f5f1e8', positionX: 50, positionY: 50 });
  assert.equal(r.ok, false);
});

test('validateBackgroundChoice: rejects color with wrong length', () => {
  const short = validateBackgroundChoice({ kind: 'color', ref: 'f5f', positionX: 50, positionY: 50 });
  assert.equal(short.ok, false);
  const long = validateBackgroundChoice({ kind: 'color', ref: 'f5f1e8aa', positionX: 50, positionY: 50 });
  assert.equal(long.ok, false);
});

test('validateBackgroundChoice: rejects uppercase hex color (lowercase required)', () => {
  const r = validateBackgroundChoice({ kind: 'color', ref: 'F5F1E8', positionX: 50, positionY: 50 });
  assert.equal(r.ok, false);
});
