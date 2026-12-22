'use client';

/**
 * StickerPicker — device-local sticker tray.
 *
 * The owner can upload a small image file and reuse it as a chat
 * sticker. Storage is device-local (localStorage-backed via
 * src/lib/chat/stickers.ts) because the D:\nx storage-boundary policy
 * refuses free-personal cloud writes and the owner directive
 * 2026-12-22 forbids introducing a new storage bucket in this
 * workstream.
 *
 * Honest state surfaces:
 *   - "Stickers unavailable on this device" when localStorage is blocked
 *     (private browsing, quota, etc.).
 *   - "Stickers you add here stay on this device — they will not sync
 *      to your other devices." documented in the empty state.
 *
 * Cross-device sync is a BLOCKED dependency (requires server storage
 * bucket + schema). The tray does not fake it.
 */

import { useEffect, useRef, useState } from 'react';
import {
  addSticker,
  isStickerStorageAvailable,
  listStickers,
  removeSticker,
  type StickerRecord,
} from '@/lib/chat/stickers';

export default function StickerPicker({
  onPick,
  onClose,
}: {
  onPick: (dataUrl: string) => void;
  onClose?: () => void;
}) {
  const [rows, setRows] = useState<StickerRecord[]>([]);
  const [available, setAvailable] = useState<boolean>(true);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setAvailable(isStickerStorageAvailable());
    setRows(listStickers());
  }, []);

  function refresh() {
    setRows(listStickers());
  }

  function onUpload(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice('Only image files are supported.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const result = addSticker({ name: file.name, dataUrl });
      if (!result.ok) {
        const msg: Record<string, string> = {
          unavailable: 'Device storage is unavailable.',
          too_large: 'Sticker is too large. Please pick an image under ~128KB.',
          invalid_data: 'Image could not be read.',
          write_failed: 'Could not save sticker to this device.',
        };
        setNotice(msg[result.code] ?? 'Could not save sticker.');
        return;
      }
      setNotice('Sticker added.');
      refresh();
    };
    reader.onerror = () => setNotice('Could not read file.');
    reader.readAsDataURL(file);
  }

  function onRemove(id: string) {
    if (removeSticker(id)) {
      setNotice('Sticker removed.');
      refresh();
    } else {
      setNotice('Could not remove sticker.');
    }
  }

  return (
    <div
      role="dialog"
      aria-label="Sticker picker"
      className="w-[320px] max-h-[380px] bg-white border border-ink-200 rounded-lg shadow-lg flex flex-col overflow-hidden"
    >
      <div className="flex items-center gap-2 p-2 border-b border-ink-100">
        <div className="text-sm font-semibold text-ink-800">Stickers</div>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={!available}
            className="text-xs px-2 py-1 rounded bg-brand-500 hover:bg-brand-600 disabled:bg-ink-300 text-white"
          >
            Add
          </button>
          <input ref={fileRef} type="file" accept="image/*" onChange={onUpload} className="hidden" aria-hidden="true" />
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sticker picker"
              className="text-xs px-2 py-1 rounded text-ink-600 hover:bg-ink-100"
            >
              Close
            </button>
          )}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {!available && (
          <div className="p-3 text-sm text-ink-700 bg-yellow-50 border border-yellow-200 rounded">
            Stickers unavailable on this device — browser storage is blocked.
          </div>
        )}
        {available && rows.length === 0 && (
          <div className="p-3 text-sm text-ink-600 bg-ink-50 border border-ink-200 rounded">
            <div className="font-semibold mb-1">No stickers yet</div>
            <div className="text-[12px]">
              Tap <span className="font-semibold">Add</span> to upload a small image (under ~128KB).
              Stickers you add here stay on this device — they will not sync to your other devices.
            </div>
          </div>
        )}
        {rows.length > 0 && (
          <div className="grid grid-cols-3 gap-1.5">
            {rows.map((s) => (
              <div key={s.id} className="relative aspect-square bg-ink-100 rounded overflow-hidden group">
                <button
                  type="button"
                  onClick={() => onPick(s.dataUrl)}
                  aria-label={`Send sticker ${s.name}`}
                  className="absolute inset-0 focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.dataUrl} alt="" className="w-full h-full object-contain p-1" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(s.id)}
                  aria-label={`Remove sticker ${s.name}`}
                  className="absolute top-0.5 right-0.5 h-5 w-5 grid place-items-center text-[10px] rounded-full bg-white/90 border border-ink-200 text-ink-700 opacity-0 group-hover:opacity-100 focus:opacity-100"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      {notice && (
        <div role="status" aria-live="polite" className="px-3 py-1.5 text-[11px] text-ink-600 border-t border-ink-100 bg-ink-50">
          {notice}
        </div>
      )}
    </div>
  );
}
