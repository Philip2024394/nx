/**
 * NEX Link Page — video metadata probe.
 *
 * Pure-TypeScript parser for the two accepted container formats:
 *   - MP4 / ISO BMFF: walks top-level boxes to find `moov` → `trak` →
 *     `tkhd` (dimensions) and `moov` → `mvhd` (duration).
 *   - WebM / Matroska: walks EBML elements looking for the Segment →
 *     SegmentInformation → Duration and Segment → Tracks → TrackEntry →
 *     Video → PixelWidth/PixelHeight.
 *
 * This replaces the stubbed `probeVideo` in the API route. No ffmpeg, no
 * ffprobe binary, no WASM — the parser runs in the same Node/Edge runtime
 * as the rest of the route and reads only the metadata atoms it needs.
 *
 * Owner directive 2026-12-28: "Do not use a stubbed probe." This probe is
 * conservative — anything it cannot parse returns null so the service
 * surfaces `metadata_unreadable` rather than letting garbage through.
 */
import type { VideoProbeMetadata } from './video-service.ts';
import type { LinkPageUploadVideoMime } from './types.ts';

/* ------------------------------------------------------------------ *
 * MP4 / ISO BMFF parser.
 *
 * Box layout (Big-Endian):
 *   [size:4][type:4][payload: size-8]
 * Size=1 means "use 64-bit size at offset 8..16".
 * ------------------------------------------------------------------ */

function readU32BE(b: Uint8Array, o: number): number {
  return (b[o]! * 0x1_000_000) + (b[o + 1]! << 16) + (b[o + 2]! << 8) + b[o + 3]!;
}

function readU64BE(b: Uint8Array, o: number): number {
  // JS numbers safe up to 2^53 — file sizes/durations well under that.
  const hi = readU32BE(b, o);
  const lo = readU32BE(b, o + 4);
  return hi * 0x1_0000_0000 + lo;
}

function readAscii4(b: Uint8Array, o: number): string {
  return String.fromCharCode(b[o]!, b[o + 1]!, b[o + 2]!, b[o + 3]!);
}

interface Mp4Box {
  type: string;
  start: number;       // offset of box header
  payloadStart: number;
  payloadEnd: number;
}

/** Iterate direct child boxes of [start, end). */
function* mp4Children(b: Uint8Array, start: number, end: number): Generator<Mp4Box> {
  let p = start;
  while (p + 8 <= end) {
    let size = readU32BE(b, p);
    const type = readAscii4(b, p + 4);
    let payloadStart = p + 8;
    if (size === 1) {
      if (p + 16 > end) return;
      size = readU64BE(b, p + 8);
      payloadStart = p + 16;
    } else if (size === 0) {
      // size=0 means "to end of file" — accept.
      size = end - p;
    }
    if (size < 8 || p + size > end) return;
    yield { type, start: p, payloadStart, payloadEnd: p + size };
    p += size;
  }
}

function findMp4Child(b: Uint8Array, start: number, end: number, type: string): Mp4Box | null {
  for (const box of mp4Children(b, start, end)) {
    if (box.type === type) return box;
  }
  return null;
}

function parseMvhd(b: Uint8Array, box: Mp4Box): { durationMs: number } | null {
  const o = box.payloadStart;
  if (o + 4 > box.payloadEnd) return null;
  const version = b[o];
  // mvhd layout:
  // v=0: version(1) flags(3) created(4) modified(4) timescale(4) duration(4)
  // v=1: version(1) flags(3) created(8) modified(8) timescale(4) duration(8)
  if (version === 0) {
    if (o + 20 > box.payloadEnd) return null;
    const timescale = readU32BE(b, o + 12);
    const duration = readU32BE(b, o + 16);
    if (!timescale) return null;
    return { durationMs: Math.round((duration / timescale) * 1000) };
  }
  if (version === 1) {
    if (o + 32 > box.payloadEnd) return null;
    const timescale = readU32BE(b, o + 20);
    const duration = readU64BE(b, o + 24);
    if (!timescale) return null;
    return { durationMs: Math.round((duration / timescale) * 1000) };
  }
  return null;
}

function parseTkhd(b: Uint8Array, box: Mp4Box): { width: number; height: number } | null {
  const o = box.payloadStart;
  if (o + 4 > box.payloadEnd) return null;
  const version = b[o];
  // tkhd layout ends with 36 bytes of matrix(36) + width(4 fixed-point 16.16) + height(4 fixed-point 16.16)
  // We only need the tail — compute offset by version.
  // v=0: 1+3+4+4+4+4+4 = 24 bytes header, then +16 matrix skip... but the
  //      full fixed layout up to matrix start differs by version:
  //      v=0: 4 flags + 4 created + 4 modified + 4 trackID + 4 reserved + 4 duration + 8 reserved + 2 layer + 2 altGroup + 2 vol + 2 reserved = 40 bytes
  //      v=1: +8 bytes each for created/modified/duration = 52 bytes
  // Then 36 bytes matrix, then 4 width, 4 height.
  const headerLen = version === 1 ? 4 + 8 + 8 + 4 + 4 + 8 + 2 + 2 + 2 + 2 : 4 + 4 + 4 + 4 + 4 + 4 + 8 + 2 + 2 + 2 + 2;
  const matrixLen = 36;
  const wOff = o + headerLen + matrixLen;
  if (wOff + 8 > box.payloadEnd) return null;
  const wFixed = readU32BE(b, wOff);
  const hFixed = readU32BE(b, wOff + 4);
  // 16.16 fixed-point — integer part is high 16 bits.
  const width = (wFixed >>> 16) & 0xffff;
  const height = (hFixed >>> 16) & 0xffff;
  if (!width || !height) return null;
  return { width, height };
}

function probeMp4(bytes: Uint8Array): VideoProbeMetadata | null {
  // Find moov at top level.
  let moov: Mp4Box | null = null;
  for (const box of mp4Children(bytes, 0, bytes.length)) {
    if (box.type === 'moov') { moov = box; break; }
    // Common: ftyp, free, mdat appear before moov in web-optimised files
    // but moov may be anywhere. We scan the whole file.
  }
  if (!moov) return null;

  const mvhd = findMp4Child(bytes, moov.payloadStart, moov.payloadEnd, 'mvhd');
  if (!mvhd) return null;
  const durationInfo = parseMvhd(bytes, mvhd);
  if (!durationInfo) return null;

  // Iterate trak boxes; pick the first one whose tkhd yields non-zero w/h.
  for (const box of mp4Children(bytes, moov.payloadStart, moov.payloadEnd)) {
    if (box.type !== 'trak') continue;
    const tkhd = findMp4Child(bytes, box.payloadStart, box.payloadEnd, 'tkhd');
    if (!tkhd) continue;
    const dim = parseTkhd(bytes, tkhd);
    if (dim && dim.width > 0 && dim.height > 0) {
      return { width: dim.width, height: dim.height, durationMs: durationInfo.durationMs };
    }
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * WebM / EBML parser.
 *
 * EBML variable-length encoding:
 *   - Element ID: 1..4 bytes, leading byte encodes length via leading 1 bit.
 *   - Size:       1..8 bytes, same scheme, high bit is the width marker.
 *
 * We only decode the elements we need:
 *   Segment (0x18538067) →
 *     Info (0x1549A966) →
 *       TimecodeScale (0x2AD7B1)   — nanoseconds per timecode unit (default 1,000,000)
 *       Duration      (0x4489)     — float (f32/f64), in timecode units
 *     Tracks (0x1654AE6B) →
 *       TrackEntry (0xAE) →
 *         Video (0xE0) →
 *           PixelWidth  (0xB0)
 *           PixelHeight (0xBA)
 * ------------------------------------------------------------------ */

function readVInt(
  b: Uint8Array,
  o: number,
  end: number,
  maxBytes: number,
): { value: number; length: number; raw: number } | null {
  if (o >= end) return null;
  const first = b[o]!;
  if (first === 0) return null; // reserved
  let length = 0;
  let mask = 0x80;
  while (mask) {
    length++;
    if (first & mask) break;
    mask >>= 1;
  }
  if (length === 0 || length > maxBytes || o + length > end) return null;
  // Strip length marker from first byte for the "value" form.
  let value = first & (mask - 1);
  let raw = first;
  for (let i = 1; i < length; i++) {
    value = value * 256 + b[o + i]!;
    raw = raw * 256 + b[o + i]!;
  }
  return { value, length, raw };
}

function readEbmlId(b: Uint8Array, o: number, end: number): { id: number; length: number } | null {
  const v = readVInt(b, o, end, 4);
  if (!v) return null;
  return { id: v.raw, length: v.length };
}

function readEbmlSize(b: Uint8Array, o: number, end: number): { size: number; length: number } | null {
  const v = readVInt(b, o, end, 8);
  if (!v) return null;
  return { size: v.value, length: v.length };
}

function readFloatBE(b: Uint8Array, o: number, byteLen: number): number | null {
  if (byteLen === 4) {
    const view = new DataView(b.buffer, b.byteOffset + o, 4);
    return view.getFloat32(0, false);
  }
  if (byteLen === 8) {
    const view = new DataView(b.buffer, b.byteOffset + o, 8);
    return view.getFloat64(0, false);
  }
  if (byteLen === 0) return 0;
  return null;
}

function readUintBE(b: Uint8Array, o: number, byteLen: number): number {
  let v = 0;
  for (let i = 0; i < byteLen; i++) v = v * 256 + b[o + i]!;
  return v;
}

const EBML_SEGMENT = 0x18538067;
const EBML_INFO = 0x1549A966;
const EBML_TIMECODE_SCALE = 0x2AD7B1;
const EBML_DURATION = 0x4489;
const EBML_TRACKS = 0x1654AE6B;
const EBML_TRACK_ENTRY = 0xAE;
const EBML_VIDEO = 0xE0;
const EBML_PIXEL_WIDTH = 0xB0;
const EBML_PIXEL_HEIGHT = 0xBA;

interface WebmScan {
  width: number | null;
  height: number | null;
  timecodeScaleNs: number;
  durationUnits: number | null;
}

function scanWebm(bytes: Uint8Array, start: number, end: number, out: WebmScan, depth: number): void {
  if (depth > 8) return; // don't recurse into unknowns forever
  let p = start;
  while (p < end) {
    const id = readEbmlId(bytes, p, end);
    if (!id) return;
    const sz = readEbmlSize(bytes, p + id.length, end);
    if (!sz) return;
    const bodyStart = p + id.length + sz.length;
    const bodyEnd = bodyStart + sz.size;
    if (bodyEnd > end) return;

    switch (id.id) {
      case EBML_SEGMENT:
      case EBML_INFO:
      case EBML_TRACKS:
      case EBML_TRACK_ENTRY:
      case EBML_VIDEO:
        scanWebm(bytes, bodyStart, bodyEnd, out, depth + 1);
        break;
      case EBML_TIMECODE_SCALE:
        out.timecodeScaleNs = readUintBE(bytes, bodyStart, sz.size) || out.timecodeScaleNs;
        break;
      case EBML_DURATION: {
        const f = readFloatBE(bytes, bodyStart, sz.size);
        if (f !== null) out.durationUnits = f;
        break;
      }
      case EBML_PIXEL_WIDTH: {
        const w = readUintBE(bytes, bodyStart, sz.size);
        if (w > 0 && out.width === null) out.width = w;
        break;
      }
      case EBML_PIXEL_HEIGHT: {
        const h = readUintBE(bytes, bodyStart, sz.size);
        if (h > 0 && out.height === null) out.height = h;
        break;
      }
      default:
        // skip unknown
        break;
    }
    p = bodyEnd;
  }
}

function probeWebm(bytes: Uint8Array): VideoProbeMetadata | null {
  const out: WebmScan = {
    width: null,
    height: null,
    timecodeScaleNs: 1_000_000, // WebM default: 1ms per unit
    durationUnits: null,
  };
  scanWebm(bytes, 0, bytes.length, out, 0);
  if (!out.width || !out.height || out.durationUnits === null) return null;
  const durationMs = Math.round((out.durationUnits * out.timecodeScaleNs) / 1_000_000);
  if (durationMs <= 0) return null;
  return { width: out.width, height: out.height, durationMs };
}

/**
 * Probe a video buffer. Returns null for malformed / unsupported bytes —
 * the service layer surfaces this as `metadata_unreadable`.
 */
export async function probeVideoBytes(
  bytes: Uint8Array,
  mime: LinkPageUploadVideoMime,
): Promise<VideoProbeMetadata | null> {
  try {
    if (mime === 'video/mp4') return probeMp4(bytes);
    if (mime === 'video/webm') return probeWebm(bytes);
    return null;
  } catch {
    return null;
  }
}

/** Synchronous variant for tests. */
export function probeVideoBytesSync(
  bytes: Uint8Array,
  mime: LinkPageUploadVideoMime,
): VideoProbeMetadata | null {
  try {
    if (mime === 'video/mp4') return probeMp4(bytes);
    if (mime === 'video/webm') return probeWebm(bytes);
    return null;
  } catch {
    return null;
  }
}
