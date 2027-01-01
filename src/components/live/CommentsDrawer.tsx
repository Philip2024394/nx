'use client';

/**
 * NEX Live — comments drawer.
 *
 * Owner-sealed: "Separate from private chat conversations." This drawer
 * reads/writes ONLY through /api/live/posts/[id]/comments — it never
 * touches the chat/conversation surface. Public comment UX: add, edit
 * (own), soft-delete (own or post creator).
 */
import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import Avatar from '../Avatar';

interface CommentView {
  id: string;
  body: string;
  createdAt: string;
  editedAt: string | null;
  author: { userId: string; displayName: string; slug: string | null; profileImage: string | null };
}

interface Props {
  postId: string;
  creatorUserId: string;
  isClaimed: boolean;
  viewerUserId: string | null;
  open: boolean;
  onClose: () => void;
  onCountChange?: (delta: number) => void;
}

export function CommentsDrawer({ postId, creatorUserId, isClaimed, viewerUserId, open, onClose, onCountChange }: Props) {
  const [comments, setComments] = useState<CommentView[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [pending, startTransition] = useTransition();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      setLoading(true); setError(null);
      try {
        const r = await fetch(`/api/live/posts/${postId}/comments`);
        const j = await r.json();
        if (!r.ok || !j.ok) throw new Error(j.error ?? 'load_failed');
        if (!cancelled) setComments(j.comments);
      } catch (e) {
        if (!cancelled) setError(String((e as Error).message));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, postId]);

  function submitDraft(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !isClaimed || pending) return;
    startTransition(async () => {
      try {
        const r = await fetch(`/api/live/posts/${postId}/comments`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ body }),
        });
        const j = await r.json();
        if (!r.ok || !j.ok) throw new Error(j.error ?? 'post_failed');
        const author = {
          userId: j.comment.authorUserId,
          displayName: 'You',
          slug: null,
          profileImage: null,
        };
        setComments((prev) => [...prev, { ...j.comment, author }]);
        setDraft('');
        onCountChange?.(1);
      } catch (e) {
        setError(String((e as Error).message));
      }
    });
  }

  async function submitEdit(commentId: string) {
    const body = editDraft.trim();
    if (!body) return;
    const r = await fetch(`/api/live/comments/${commentId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ body }),
    });
    const j = await r.json();
    if (!r.ok || !j.ok) { setError(j.error ?? 'edit_failed'); return; }
    setComments((prev) => prev.map((c) => c.id === commentId ? { ...c, body: j.comment.body, editedAt: j.comment.editedAt } : c));
    setEditingId(null);
    setEditDraft('');
  }

  async function removeComment(commentId: string) {
    const r = await fetch(`/api/live/comments/${commentId}`, { method: 'DELETE' });
    const j = await r.json();
    if (!r.ok || !j.ok) { setError(j.error ?? 'delete_failed'); return; }
    setComments((prev) => prev.filter((c) => c.id !== commentId));
    onCountChange?.(-1);
  }

  if (!open) return null;

  return (
    // Owner directive 2026-12-29 — slider chrome unified to the NEX
    // Directory language (tinted-black panel, orange rim, ambient
    // glow). Secondary text uses ink-300; destructive stays red-400.
    <div className="fixed inset-0 z-40 flex items-end" role="dialog" aria-label="Comments">
      <button type="button" aria-label="Close comments" onClick={onClose} className="absolute inset-0 bg-black/60" />
      <div className="relative z-10 flex h-[70dvh] w-full flex-col rounded-t-2xl bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white border-t-2 border-brand-500/60 shadow-[0_-12px_32px_-10px_rgba(255,114,0,0.35),inset_0_1px_0_rgba(255,255,255,0.08)]">
        <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 className="text-base font-semibold text-white">Comments</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-ink-300 hover:text-white text-lg leading-none">×</button>
        </header>
        <div className="flex-1 overflow-y-auto">
          {loading && <p className="p-4 text-sm text-ink-300">Loading…</p>}
          {!loading && comments.length === 0 && <p className="p-4 text-sm text-ink-300">Be the first to comment.</p>}
          <ul className="divide-y divide-white/10">
            {comments.map((c) => {
              const mine = viewerUserId === c.author.userId;
              const canModerate = mine || viewerUserId === creatorUserId;
              const authorHref = c.author.slug ? `/${c.author.slug}` : '#';
              const isEditing = editingId === c.id;
              return (
                <li key={c.id} className="flex gap-3 px-4 py-3">
                  {/* Avatar resolves `preset:<id>` strings into the real
                      /avatar-presets/* asset — raw `<img>` here broke the
                      HQ managed-account avatars. The brand-500/40 ring is
                      preserved via the wrapping span. */}
                  <span className="inline-flex h-8 w-8 flex-none overflow-hidden rounded-full ring-1 ring-brand-500/40">
                    <Avatar
                      name={c.author.displayName}
                      src={c.author.profileImage}
                      size={32}
                      rounded="full"
                      decorative
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm">
                      <Link href={authorHref} prefetch={false} className="font-medium text-white hover:underline">
                        {c.author.displayName}
                      </Link>
                      <span className="text-xs text-ink-400">
                        {new Date(c.createdAt).toLocaleString()}
                        {c.editedAt && <span className="ml-1 italic">edited</span>}
                      </span>
                    </div>
                    {isEditing ? (
                      <div className="mt-1 flex gap-2">
                        <input
                          type="text"
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          className="flex-1 rounded-md border border-white/20 bg-black/40 px-2 py-1 text-sm text-white placeholder-ink-400 focus:border-brand-500 focus:outline-none"
                        />
                        <button type="button" onClick={() => submitEdit(c.id)} className="rounded-md bg-brand-500 hover:bg-brand-600 px-3 py-1 text-xs font-semibold text-white shadow-[0_2px_6px_rgba(255,114,0,0.4)]">Save</button>
                        <button type="button" onClick={() => { setEditingId(null); setEditDraft(''); }} className="rounded-md px-3 py-1 text-xs text-ink-300 hover:text-white">Cancel</button>
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap text-sm text-ink-100">{c.body}</p>
                    )}
                    {!isEditing && canModerate && (
                      <div className="mt-1 flex gap-3 text-xs text-ink-400">
                        {mine && (
                          <button type="button" onClick={() => { setEditingId(c.id); setEditDraft(c.body); }} className="hover:text-white">Edit</button>
                        )}
                        <button type="button" onClick={() => removeComment(c.id)} className="hover:text-red-400">Delete</button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        {isClaimed ? (
          <form onSubmit={submitDraft} className="flex items-center gap-2 border-t border-white/10 px-4 py-3">
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={500}
              placeholder="Add a comment…"
              className="flex-1 rounded-full border border-white/20 bg-black/40 px-4 py-2 text-sm text-white placeholder-ink-400 focus:border-brand-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim() || pending}
              className="rounded-full bg-brand-500 hover:bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_8px_rgba(255,114,0,0.45)] disabled:opacity-50 disabled:shadow-none"
            >
              Post
            </button>
          </form>
        ) : (
          <div className="border-t border-white/10 px-4 py-3 text-sm text-ink-300">
            <Link href="/claim" prefetch={false} className="font-medium text-brand-400 hover:text-brand-300 hover:underline">Claim your NEX account</Link>
            {' '}to comment.
          </div>
        )}
        {error && <div role="alert" className="border-t border-red-500/40 bg-red-500/10 px-4 py-2 text-xs text-red-200">{error}</div>}
      </div>
    </div>
  );
}
