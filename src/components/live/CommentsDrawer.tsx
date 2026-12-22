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
    <div className="fixed inset-0 z-40 flex items-end" role="dialog" aria-label="Comments">
      <button type="button" aria-label="Close comments" onClick={onClose} className="absolute inset-0 bg-black/40" />
      <div className="relative z-10 flex h-[70dvh] w-full flex-col rounded-t-2xl bg-white text-gray-900 shadow-2xl">
        <header className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="text-base font-semibold">Comments</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-500 hover:text-gray-900">×</button>
        </header>
        <div className="flex-1 overflow-y-auto">
          {loading && <p className="p-4 text-sm text-gray-500">Loading…</p>}
          {!loading && comments.length === 0 && <p className="p-4 text-sm text-gray-500">Be the first to comment.</p>}
          <ul className="divide-y divide-gray-100">
            {comments.map((c) => {
              const mine = viewerUserId === c.author.userId;
              const canModerate = mine || viewerUserId === creatorUserId;
              const authorHref = c.author.slug ? `/${c.author.slug}` : '#';
              const isEditing = editingId === c.id;
              return (
                <li key={c.id} className="flex gap-3 px-4 py-3">
                  {c.author.profileImage ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={c.author.profileImage} alt="" className="h-8 w-8 flex-none rounded-full object-cover" />
                  ) : (
                    <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-gray-200 text-xs font-semibold">
                      {c.author.displayName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm">
                      <Link href={authorHref} prefetch={false} className="font-medium hover:underline">
                        {c.author.displayName}
                      </Link>
                      <span className="text-xs text-gray-500">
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
                          className="flex-1 rounded-md border border-gray-300 px-2 py-1 text-sm"
                        />
                        <button type="button" onClick={() => submitEdit(c.id)} className="rounded-md bg-gray-900 px-3 py-1 text-xs font-semibold text-white">Save</button>
                        <button type="button" onClick={() => { setEditingId(null); setEditDraft(''); }} className="rounded-md px-3 py-1 text-xs text-gray-500">Cancel</button>
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap text-sm text-gray-800">{c.body}</p>
                    )}
                    {!isEditing && canModerate && (
                      <div className="mt-1 flex gap-3 text-xs text-gray-500">
                        {mine && (
                          <button type="button" onClick={() => { setEditingId(c.id); setEditDraft(c.body); }} className="hover:text-gray-900">Edit</button>
                        )}
                        <button type="button" onClick={() => removeComment(c.id)} className="hover:text-red-600">Delete</button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        {isClaimed ? (
          <form onSubmit={submitDraft} className="flex items-center gap-2 border-t border-gray-200 px-4 py-3">
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={500}
              placeholder="Add a comment…"
              className="flex-1 rounded-full border border-gray-300 px-4 py-2 text-sm focus:border-gray-900 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim() || pending}
              className="rounded-full bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Post
            </button>
          </form>
        ) : (
          <div className="border-t border-gray-200 px-4 py-3 text-sm text-gray-500">
            <Link href="/claim" prefetch={false} className="font-medium text-gray-900 hover:underline">Claim your NEX account</Link>
            {' '}to comment.
          </div>
        )}
        {error && <div role="alert" className="border-t border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">{error}</div>}
      </div>
    </div>
  );
}
