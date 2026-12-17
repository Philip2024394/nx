'use client';
/**
 * AvatarPicker — modal-style dialog that lets a user:
 *   1. Pick one of the preset avatars (instant, no upload).
 *   2. Upload their own image from phone or computer (resized to
 *      256x256 WebP on the client before the PATCH, so we never send a
 *      multi-megabyte camera photo over the wire).
 *   3. Remove their current avatar (falls back to the initials tile).
 *
 * Why client-side resize: the JSON store holds images as data URLs in
 * `profileImage`. Writing a 4MB phone photo into that field would bloat
 * store.json and slow every subsequent load. Resizing to 256px WebP
 * yields ~15–40 KB per avatar — safe to store inline.
 *
 * The picker does not commit anything until the user presses "Save". A
 * selected-but-unsaved choice is kept in local state so switching
 * between preset and upload is cheap.
 */
import { useRef, useState, useTransition } from 'react';
import { PRESET_AVATARS, UserAvatar } from '@/lib/avatars';
import type { NexUser } from '@/lib/types';

interface Props {
  user: NexUser;
  onClose: () => void;
  onSaved: (user: NexUser) => void;
}

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB input ceiling (we resize)

export default function AvatarPicker({ user, onClose, onSaved }: Props) {
  const [choice, setChoice] = useState<string | null>(user.profileImage ?? null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isProcessing, setIsProcessing] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setUploadError(null);
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file later
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Please choose an image file.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError('Image is larger than 10 MB.');
      return;
    }
    setIsProcessing(true);
    try {
      const dataUrl = await resizeToSquareDataUrl(file, 256);
      setChoice(dataUrl);
    } catch {
      setUploadError('Could not read that image.');
    } finally {
      setIsProcessing(false);
    }
  }

  function save() {
    setSaveError(null);
    startTransition(async () => {
      const r = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ profileImage: choice }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({})) as { error?: string };
        setSaveError(d.error ?? 'update_failed');
        return;
      }
      const data = await r.json() as { user: NexUser };
      onSaved(data.user);
    });
  }

  const hasCustomChoice = typeof choice === 'string' && !choice.startsWith('preset:');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose avatar"
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 px-4"
      onClick={(e) => { if (e.target === e.currentTarget && !isPending) onClose(); }}
    >
      <div className="max-w-md w-full bg-white rounded-2xl shadow-soft p-5 max-h-[90vh] overflow-y-auto">
        <header className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-ink-700">Choose avatar</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="text-xs font-semibold text-ink-400 hover:text-ink-700 disabled:opacity-40"
            aria-label="Close"
          >
            Close
          </button>
        </header>

        {/* Preview */}
        <div className="flex items-center gap-4 rounded-xl border border-ink-100 p-3 mb-4">
          <UserAvatar
            profileImage={choice}
            displayName={user.displayName}
            size={64}
          />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-ink-700">Preview</div>
            <div className="text-[11px] text-ink-400 mt-0.5 truncate">
              {choice == null
                ? 'No avatar — a coloured initial will be shown.'
                : choice.startsWith('preset:')
                  ? 'Preset avatar'
                  : 'Your uploaded photo'}
            </div>
          </div>
        </div>

        {/* Presets grid */}
        <section>
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-400 mb-2">
            Preset avatars
          </h3>
          <div className="grid grid-cols-4 gap-2">
            {PRESET_AVATARS.map((p) => {
              const ref = `preset:${p.id}`;
              const selected = choice === ref;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setChoice(ref)}
                  className={`rounded-xl p-1 transition grid place-items-center ${
                    selected
                      ? 'ring-2 ring-brand-500 bg-brand-500/5'
                      : 'ring-1 ring-ink-100 hover:ring-ink-200'
                  }`}
                  aria-label={p.label}
                  aria-pressed={selected}
                >
                  <UserAvatar profileImage={ref} size={56} />
                </button>
              );
            })}
          </div>
        </section>

        {/* Upload */}
        <section className="mt-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-400 mb-2">
            Or upload your own
          </h3>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={onFileChange}
            className="hidden"
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={isProcessing}
              className="rounded-xl border border-ink-200 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-40"
            >
              {isProcessing ? 'Processing…' : hasCustomChoice ? 'Change photo' : 'Choose photo'}
            </button>
            <button
              type="button"
              onClick={() => setChoice(null)}
              disabled={choice === null}
              className="rounded-xl border border-ink-200 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-40"
            >
              Remove avatar
            </button>
          </div>
          <p className="mt-2 text-[11px] text-ink-400 leading-relaxed">
            We resize your photo to 256×256 on your device before saving. No original is
            uploaded.
          </p>
          {uploadError && <div className="mt-2 text-xs text-off">{uploadError}</div>}
        </section>

        {saveError && <div className="mt-3 text-xs text-off">Could not save: {saveError}</div>}

        {/* Actions */}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="rounded-xl border border-ink-200 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={isPending || isProcessing}
            className="rounded-xl bg-brand-500 text-white py-2.5 text-sm font-semibold hover:bg-brand-600 disabled:opacity-40"
          >
            {isPending ? 'Saving…' : 'Save avatar'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Client-side image resize                                            */
/* ------------------------------------------------------------------ */
/**
 * Load a File, draw it into a square canvas (cover-cropped to the
 * largest centred square), and return a WebP data URL at ~0.82 quality.
 *
 * Why WebP: ~30% smaller than JPEG for photo content at matched
 * quality. All current evergreen browsers support decoding it, so we
 * never serve it back to a client that can't render it.
 *
 * Why not canvas.toBlob + object URL: we need the data URL to go into
 * the JSON store directly; an object URL is scoped to the page session
 * and wouldn't round-trip.
 */
async function resizeToSquareDataUrl(file: File, size: number): Promise<string> {
  const img = await loadImage(file);
  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;
  const edge = Math.min(srcW, srcH);
  const sx = (srcW - edge) / 2;
  const sy = (srcH - edge) / 2;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no_canvas_ctx');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, edge, edge, 0, 0, size, size);

  // Prefer WebP; fall back to JPEG if the browser refuses (older Safari).
  const webp = canvas.toDataURL('image/webp', 0.82);
  if (webp.startsWith('data:image/webp')) return webp;
  return canvas.toDataURL('image/jpeg', 0.85);
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('read_error'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('decode_error'));
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
