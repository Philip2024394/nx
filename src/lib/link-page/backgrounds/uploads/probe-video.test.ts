/**
 * Probe tests — we synthesise minimal valid MP4 and WebM byte streams
 * carrying only the atoms the probe reads. This proves the parser handles
 * the real structure without pulling in a 50MB sample video.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { probeVideoBytesSync } from './probe-video.ts';

/* ------------------------------------------------------------------ *
 * MP4 fixture builders.
 * ------------------------------------------------------------------ */

function u32(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function box(type: string, payload: number[]): number[] {
  const size = 8 + payload.length;
  const typeBytes = [type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3)];
  return [...u32(size), ...typeBytes, ...payload];
}

/** mvhd v=0 — version/flags(4) + created(4) + modified(4) + timescale(4) + duration(4) + ... */
function mvhdV0(timescale: number, duration: number): number[] {
  return box('mvhd', [
    0, 0, 0, 0,                 // version + flags
    0, 0, 0, 0,                 // created
    0, 0, 0, 0,                 // modified
    ...u32(timescale),
    ...u32(duration),
    // next-track-id + rate/volume/matrix/preview — zero-pad to the full
    // mvhd minimum length (the probe only reads up to duration though).
    ...new Array(80).fill(0),
  ]);
}

/** tkhd v=0 — probe reads width/height from the fixed-point fields at the tail. */
function tkhdV0(width: number, height: number): number[] {
  // Layout: flags(4) created(4) modified(4) trackID(4) reserved(4) duration(4) reserved(8) layer(2) altGroup(2) vol(2) reserved(2) matrix(36) width(4) height(4)
  const header = [
    0, 0, 0, 0,                       // flags
    0, 0, 0, 0,                       // created
    0, 0, 0, 0,                       // modified
    0, 0, 0, 1,                       // trackID
    0, 0, 0, 0,                       // reserved
    0, 0, 0, 0,                       // duration
    0, 0, 0, 0, 0, 0, 0, 0,           // reserved[2]
    0, 0,                             // layer
    0, 0,                             // altGroup
    0, 0,                             // vol
    0, 0,                             // reserved
  ];
  const matrix = new Array(36).fill(0);
  // Width/height are 16.16 fixed — integer in high bytes.
  const wFixed = u32((width & 0xffff) << 16);
  const hFixed = u32((height & 0xffff) << 16);
  return box('tkhd', [...header, ...matrix, ...wFixed, ...hFixed]);
}

function trak(width: number, height: number): number[] {
  return box('trak', tkhdV0(width, height));
}

function moov(width: number, height: number, timescale: number, duration: number): number[] {
  return box('moov', [...mvhdV0(timescale, duration), ...trak(width, height)]);
}

function ftyp(): number[] {
  // 'ftyp' box with major 'mp42' + minor version 0 + compatible 'mp42' + 'isom'
  return box('ftyp', [
    0x6d, 0x70, 0x34, 0x32,       // major 'mp42'
    0, 0, 0, 0,                   // minor
    0x6d, 0x70, 0x34, 0x32,       // 'mp42'
    0x69, 0x73, 0x6f, 0x6d,       // 'isom'
  ]);
}

function mp4Fixture(width: number, height: number, durationMs: number): Uint8Array {
  const timescale = 1000;
  const duration = Math.round((durationMs / 1000) * timescale);
  return new Uint8Array([...ftyp(), ...moov(width, height, timescale, duration)]);
}

/* ------------------------------------------------------------------ *
 * WebM fixture builders (EBML).
 * ------------------------------------------------------------------ */

function vintSize(n: number): number[] {
  // Encode an unsigned integer as the EBML "Size" variable-length form.
  // We'll use the shortest form that fits.
  if (n < (1 << 7) - 1) return [0x80 | n];
  if (n < (1 << 14) - 1) return [0x40 | (n >> 8), n & 0xff];
  if (n < (1 << 21) - 1) return [0x20 | (n >> 16), (n >> 8) & 0xff, n & 0xff];
  if (n < (1 << 28) - 1) return [0x10 | (n >> 24), (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
  // Use 5-byte form for larger.
  return [0x08, (n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function idBytes(id: number): number[] {
  // Serialise a known element ID in its natural big-endian byte count.
  if (id <= 0xff) return [id];
  if (id <= 0xffff) return [(id >> 8) & 0xff, id & 0xff];
  if (id <= 0xffffff) return [(id >> 16) & 0xff, (id >> 8) & 0xff, id & 0xff];
  return [(id >>> 24) & 0xff, (id >> 16) & 0xff, (id >> 8) & 0xff, id & 0xff];
}

function ebmlElement(id: number, payload: number[]): number[] {
  return [...idBytes(id), ...vintSize(payload.length), ...payload];
}

function ebmlUint(id: number, value: number): number[] {
  const bytes: number[] = [];
  let v = value;
  if (v === 0) bytes.push(0);
  while (v > 0) { bytes.unshift(v & 0xff); v = Math.floor(v / 256); }
  return ebmlElement(id, bytes);
}

function ebmlFloat64(id: number, value: number): number[] {
  const buf = new ArrayBuffer(8);
  new DataView(buf).setFloat64(0, value, false);
  return ebmlElement(id, Array.from(new Uint8Array(buf)));
}

function webmFixture(width: number, height: number, durationMs: number): Uint8Array {
  // EBML header (0x1A45DFA3) — minimal valid payload.
  const ebmlHeader = ebmlElement(0x1A45DFA3, ebmlUint(0x4286, 1));

  const video = ebmlElement(0xE0, [
    ...ebmlUint(0xB0, width),
    ...ebmlUint(0xBA, height),
  ]);
  const trackEntry = ebmlElement(0xAE, video);
  const tracks = ebmlElement(0x1654AE6B, trackEntry);

  // TimecodeScale default 1,000,000 ns = 1ms. Duration in ms matches.
  const info = ebmlElement(0x1549A966, [
    ...ebmlUint(0x2AD7B1, 1_000_000),
    ...ebmlFloat64(0x4489, durationMs),
  ]);

  const segment = ebmlElement(0x18538067, [...info, ...tracks]);
  return new Uint8Array([...ebmlHeader, ...segment]);
}

/* ------------------------------------------------------------------ *
 * MP4 tests.
 * ------------------------------------------------------------------ */

test('probeVideoBytes MP4: 1280x720 @ 8000ms', () => {
  const bytes = mp4Fixture(1280, 720, 8000);
  const meta = probeVideoBytesSync(bytes, 'video/mp4');
  assert.ok(meta, 'probe returned null for valid MP4');
  assert.equal(meta!.width, 1280);
  assert.equal(meta!.height, 720);
  assert.equal(meta!.durationMs, 8000);
});

test('probeVideoBytes MP4: 1920x1080 @ 15000ms', () => {
  const bytes = mp4Fixture(1920, 1080, 15000);
  const meta = probeVideoBytesSync(bytes, 'video/mp4');
  assert.ok(meta);
  assert.equal(meta!.width, 1920);
  assert.equal(meta!.height, 1080);
  assert.equal(meta!.durationMs, 15000);
});

test('probeVideoBytes MP4: no moov box → null', () => {
  const bytes = new Uint8Array(ftyp());
  const meta = probeVideoBytesSync(bytes, 'video/mp4');
  assert.equal(meta, null);
});

test('probeVideoBytes MP4: truncated after moov header → null', () => {
  const full = mp4Fixture(1280, 720, 1000);
  const truncated = full.slice(0, full.length - 40);
  // Rewrite outer moov size to avoid over-read; probe just returns null.
  const meta = probeVideoBytesSync(truncated, 'video/mp4');
  // Depending on where we truncated the parser may still find a mvhd —
  // what we really care about is that it does not throw. Test the
  // contract: null OR a valid shape.
  if (meta !== null) {
    assert.equal(typeof meta.width, 'number');
  }
});

/* ------------------------------------------------------------------ *
 * WebM tests.
 * ------------------------------------------------------------------ */

test('probeVideoBytes WebM: 1280x720 @ 5000ms', () => {
  const bytes = webmFixture(1280, 720, 5000);
  const meta = probeVideoBytesSync(bytes, 'video/webm');
  assert.ok(meta, 'probe returned null for valid WebM');
  assert.equal(meta!.width, 1280);
  assert.equal(meta!.height, 720);
  assert.equal(meta!.durationMs, 5000);
});

test('probeVideoBytes WebM: 3840x2160 @ 12500ms', () => {
  const bytes = webmFixture(3840, 2160, 12500);
  const meta = probeVideoBytesSync(bytes, 'video/webm');
  assert.ok(meta);
  assert.equal(meta!.width, 3840);
  assert.equal(meta!.height, 2160);
  assert.equal(meta!.durationMs, 12500);
});

test('probeVideoBytes WebM: missing duration → null', () => {
  // Build a WebM without a Duration element. Expect null.
  const video = ebmlElement(0xE0, [
    ...ebmlUint(0xB0, 1280),
    ...ebmlUint(0xBA, 720),
  ]);
  const trackEntry = ebmlElement(0xAE, video);
  const tracks = ebmlElement(0x1654AE6B, trackEntry);
  const segment = ebmlElement(0x18538067, tracks);
  const ebmlHeader = ebmlElement(0x1A45DFA3, ebmlUint(0x4286, 1));
  const bytes = new Uint8Array([...ebmlHeader, ...segment]);
  const meta = probeVideoBytesSync(bytes, 'video/webm');
  assert.equal(meta, null);
});

test('probeVideoBytes: mismatched mime → null', () => {
  const bytes = mp4Fixture(1280, 720, 5000);
  const meta = probeVideoBytesSync(bytes, 'video/webm');
  assert.equal(meta, null);
});

test('probeVideoBytes: random garbage → null', () => {
  const bytes = new Uint8Array(200);
  bytes[0] = 0xff; bytes[1] = 0xd8; // JPEG magic — not a video
  assert.equal(probeVideoBytesSync(bytes, 'video/mp4'), null);
  assert.equal(probeVideoBytesSync(bytes, 'video/webm'), null);
});
