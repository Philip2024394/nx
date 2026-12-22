'use client';

/**
 * Device-local sticker library.
 *
 * Governance context (OWNER-SEALED 2026-12-22):
 *   - No new storage buckets, no server-side upload path.
 *   - Owner custom sticker upload is kept device-local (IndexedDB-shaped
 *     via localStorage as a transitional store until the existing device
 *     IDB layer is wired for binary payloads).
 *   - Cross-device sticker sync is a BLOCKED dependency — it would need
 *     a Supabase storage bucket and schema change, both of which require
 *     separate owner authorisation.
 *
 * Shape:
 *   StickerRecord { id, name, dataUrl, createdAt }
 *   - `dataUrl` is a base64 data: URL of the image file the user picked.
 *     Kept small (we reject uploads above ~128KB after encoding) so the
 *     localStorage ceiling is not an invisible loss vector.
 *
 * Fail-closed behaviour:
 *   - When localStorage is unavailable (private window / quota exceeded),
 *     helpers return the empty list and surface a boolean so the UI can
 *     render an honest "Stickers unavailable on this device" message.
 */

const STORAGE_KEY = 'nex.chat.stickers.v1';
const MAX_DATAURL_LEN = 180_000; // ~128KB image + headroom for base64 overhead.

export interface StickerRecord {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: string;
}

function available(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const k = `__nex_sticker_probe_${Math.random()}`;
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

function readAll(): StickerRecord[] {
  if (!available()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row): row is StickerRecord => {
      return typeof row === 'object' && row !== null
        && typeof (row as StickerRecord).id === 'string'
        && typeof (row as StickerRecord).dataUrl === 'string'
        && typeof (row as StickerRecord).name === 'string'
        && typeof (row as StickerRecord).createdAt === 'string';
    });
  } catch {
    return [];
  }
}

function writeAll(rows: StickerRecord[]): boolean {
  if (!available()) return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
    return true;
  } catch {
    return false;
  }
}

export function isStickerStorageAvailable(): boolean {
  return available();
}

export function listStickers(): StickerRecord[] {
  return readAll().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export type AddStickerResult =
  | { ok: true; record: StickerRecord }
  | { ok: false; code: 'unavailable' | 'too_large' | 'invalid_data' | 'write_failed' };

export function addSticker(input: { name: string; dataUrl: string }): AddStickerResult {
  if (!available()) return { ok: false, code: 'unavailable' };
  if (!input.dataUrl.startsWith('data:image/')) return { ok: false, code: 'invalid_data' };
  if (input.dataUrl.length > MAX_DATAURL_LEN) return { ok: false, code: 'too_large' };
  const rows = readAll();
  const record: StickerRecord = {
    id: 'sticker_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
    name: input.name.slice(0, 80) || 'Sticker',
    dataUrl: input.dataUrl,
    createdAt: new Date().toISOString(),
  };
  rows.push(record);
  if (!writeAll(rows)) return { ok: false, code: 'write_failed' };
  return { ok: true, record };
}

export function removeSticker(id: string): boolean {
  if (!available()) return false;
  const rows = readAll();
  const next = rows.filter((r) => r.id !== id);
  if (next.length === rows.length) return false;
  return writeAll(next);
}
