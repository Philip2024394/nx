'use client';

/**
 * NEX Live — publishing form.
 *
 * Supports video / image / text. Audience selector: Private / Selected /
 * Contacts / Public. Private posts must never auto-enter public
 * discovery — enforced by the API (audience must be 'public' for
 * publishPost → listPublicFeed).
 *
 * Media storage is OUT-OF-SCOPE for Stage 1. The form accepts a File,
 * uploads via `/api/upload/live-media` (sketched — existing upload
 * boundary; if absent, the server rejects with `upload_not_configured`
 * and the form surfaces that gate to the owner). For text posts, no
 * media is required.
 */
import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { FeedPostKind, FeedAudience } from '@/lib/live/types';

interface Props {
  defaultKind?: FeedPostKind;
}

const AUDIENCE_LABEL: Record<FeedAudience, string> = {
  public: 'Public — NEX Live discovery',
  contacts: 'Contacts — accepted contacts only',
  selected: 'Selected — chosen contacts only',
  private: 'Private — only me',
};

export function PublishForm({ defaultKind = 'video' }: Props) {
  const [kind, setKind] = useState<FeedPostKind>(defaultKind);
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState<FeedAudience>('public');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const router = useRouter();

  function pickFile(f: File) {
    setFile(f);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(f));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (kind !== 'text' && !file) { setError('Pick a file.'); return; }
    if (kind === 'text' && !caption.trim()) { setError('Add some text.'); return; }

    startTransition(async () => {
      let mediaSrc: string | null = null;
      let width: number | null = null;
      let height: number | null = null;
      let durationMs: number | null = null;
      let mimeType: string | null = null;

      if (file && kind !== 'text') {
        // Try the existing media upload boundary. If none exists on this
        // install, the server surfaces `upload_not_configured` and the
        // form displays the gate for owner follow-up (no silent fail).
        const fd = new FormData();
        fd.append('file', file);
        fd.append('scope', 'live');
        const up = await fetch('/api/upload/live-media', { method: 'POST', body: fd });
        if (up.status === 404) {
          setError('Media upload endpoint is not wired on this install. Owner action required.');
          return;
        }
        const upj = await up.json().catch(() => ({}));
        if (!up.ok || !upj.ok) {
          setError(upj.error ?? 'upload_failed');
          return;
        }
        mediaSrc = upj.src as string;
        width = upj.width ?? null;
        height = upj.height ?? null;
        durationMs = upj.durationMs ?? null;
        mimeType = file.type || null;
      }

      const payload = {
        kind,
        caption: caption.trim() || null,
        media: {
          src: mediaSrc,
          mimeType,
          width,
          height,
          durationMs,
          posterSrc: null,
          backgroundColor: kind === 'text' ? '#111111' : null,
        },
        music: null,
        audience,
        audienceUserIds: [],
        publish: true,
      };
      const r = await fetch('/api/live/posts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) {
        setError(j.error ?? 'publish_failed');
        return;
      }
      router.push(`/live/${j.post.id}`);
    });
  }

  return (
    <form onSubmit={submit} className="mx-auto flex max-w-xl flex-col gap-5 p-5">
      <h1 className="text-xl font-semibold text-gray-900">New Live post</h1>

      <div className="flex gap-2" role="radiogroup" aria-label="Post kind">
        {(['video', 'image', 'text'] as FeedPostKind[]).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={[
              'flex-1 rounded-full border px-3 py-2 text-sm font-medium',
              kind === k ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-700',
            ].join(' ')}
          >
            {k.charAt(0).toUpperCase() + k.slice(1)}
          </button>
        ))}
      </div>

      {kind !== 'text' && (
        <div>
          <label className="block text-sm font-medium text-gray-700">
            {kind === 'video' ? 'Video file' : 'Image file'}
          </label>
          <input
            ref={fileRef}
            type="file"
            accept={kind === 'video' ? 'video/*' : 'image/*'}
            onChange={(e) => e.target.files && e.target.files[0] && pickFile(e.target.files[0])}
            className="mt-1 block w-full text-sm"
          />
          {previewUrl && (
            <div className="mt-2 overflow-hidden rounded-lg border border-gray-200">
              {kind === 'video' ? (
                <video src={previewUrl} className="aspect-[9/16] w-full object-cover" controls playsInline />
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={previewUrl} alt="Preview" className="aspect-[9/16] w-full object-cover" />
              )}
            </div>
          )}
        </div>
      )}

      <label className="block">
        <span className="block text-sm font-medium text-gray-700">
          Caption <span className="text-xs text-gray-400">(up to 2,200 chars)</span>
        </span>
        <textarea
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          maxLength={2200}
          rows={kind === 'text' ? 6 : 3}
          className="mt-1 block w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-gray-900 focus:outline-none"
          placeholder={kind === 'text' ? 'Share a thought…' : 'Add a caption…'}
        />
      </label>

      <label className="block">
        <span className="block text-sm font-medium text-gray-700">Audience</span>
        <select
          value={audience}
          onChange={(e) => setAudience(e.target.value as FeedAudience)}
          className="mt-1 block w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-gray-900 focus:outline-none"
        >
          <option value="public">{AUDIENCE_LABEL.public}</option>
          <option value="contacts">{AUDIENCE_LABEL.contacts}</option>
          <option value="selected">{AUDIENCE_LABEL.selected}</option>
          <option value="private">{AUDIENCE_LABEL.private}</option>
        </select>
        <p className="mt-1 text-xs text-gray-500">
          Private and Selected posts are never shown in public discovery.
        </p>
      </label>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-gray-900 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? 'Publishing…' : 'Publish'}
      </button>
    </form>
  );
}
