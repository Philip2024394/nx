'use client';
/**
 * AddToCallModal — contact picker for the "Add to call" control.
 *
 * Honest scope:
 *   NX does not have Supabase-backed contacts or a group-call session
 *   layer yet. This modal presents the picker UX faithfully, lets the
 *   caller mark an invitee locally (so the stage can slot in a
 *   placeholder tile), and flags the honest limitation at the top so
 *   users understand nobody is actually being paged.
 */
import { useEffect, useState } from 'react';

export interface AddToCallContact {
  id: string;
  displayName: string;
  nexHandle?: string | null;
  imageUrl?: string | null;
}

export interface AddToCallModalProps {
  open: boolean;
  onClose: () => void;
  onInvite: (contact: AddToCallContact) => void;
  contacts: readonly AddToCallContact[];
  mediaType: 'audio' | 'video';
  /** Peers already on the call — hide them from the picker. */
  alreadyOnCall?: readonly string[];
  /** When true, hides the honest "signalling not wired" banner — set
   *  from a parent that has a real signalling layer. */
  hideHonestNotice?: boolean;
}

export default function AddToCallModal({
  open,
  onClose,
  onInvite,
  contacts,
  mediaType,
  alreadyOnCall = [],
  hideHonestNotice = false,
}: AddToCallModalProps) {
  const [filter, setFilter] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setFilter('');
      setBusyId(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const trimmed = filter.trim().toLowerCase();
  const visible = contacts
    .filter((c) => !alreadyOnCall.includes(c.id))
    .filter((c) =>
      trimmed === ''
        ? true
        : c.displayName.toLowerCase().includes(trimmed) ||
          (c.nexHandle ?? '').toLowerCase().includes(trimmed),
    );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add to call"
      className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      {/* Tinted-black container matching Settings / Call Centre tiles —
          border-2 brand-500/80 + from-ink-700 via-ink-800 to-black +
          ambient orange glow. No blue/green media-type tint. */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-3 w-full max-w-[380px] overflow-hidden rounded-2xl border-2 border-brand-500/80 bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_20px_50px_rgba(0,0,0,0.6),0_6px_18px_rgba(255,114,0,0.25)]"
      >
        <header className="flex items-center justify-between gap-3 border-b border-brand-500/20 px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold">Add to call</h2>
            <p className="truncate text-[11px] text-white/70">
              Pick a contact to bring into this {mediaType === 'video' ? 'video' : 'voice'} call
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-full bg-black/50 ring-1 ring-brand-500/40 text-white hover:bg-black/70"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <path d="M6 6l12 12M6 18L18 6" />
            </svg>
          </button>
        </header>

        {!hideHonestNotice && (
          <div className="border-b border-brand-500/20 bg-brand-500/10 px-4 py-2 text-[11px] leading-snug text-brand-400">
            Signalling isn&apos;t wired yet, so picking a contact adds a placeholder tile on your stage — no real ring is sent. Honest preview only.
          </div>
        )}

        <div className="px-3 py-2">
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search by name or @handle"
            className="w-full rounded-full bg-black/40 px-4 py-2 text-sm text-white placeholder-white/40 ring-1 ring-white/10 focus:outline-none focus:ring-brand-500/60"
          />
        </div>

        <div className="no-scrollbar max-h-[320px] overflow-y-auto px-2 pb-3">
          {visible.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-white/60">
              {trimmed ? 'No contacts match that search.' : 'No contacts available to add.'}
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {visible.map((c) => {
                const busy = busyId === c.id;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setBusyId(c.id);
                        onInvite(c);
                        // Fast UX — let parent dismiss when it slots the tile in
                        setTimeout(() => setBusyId(null), 300);
                      }}
                      disabled={busy}
                      className="group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-white/5 disabled:opacity-50"
                    >
                      {c.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={c.imageUrl}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-brand-500/40"
                        />
                      ) : (
                        <div
                          aria-hidden
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-500/20 text-sm font-black text-brand-400 ring-1 ring-brand-500/40"
                        >
                          {c.displayName.slice(0, 1).toUpperCase() || '·'}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">
                          {c.displayName}
                        </div>
                        {c.nexHandle && (
                          <div className="truncate text-[11px] text-white/55">
                            @{c.nexHandle}
                          </div>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full bg-brand-500 px-3 py-1 text-[11px] font-bold text-white shadow-[0_4px_12px_rgba(255,114,0,0.45)] ring-1 ring-brand-500/80 group-hover:bg-brand-400">
                        {busy ? 'Adding…' : 'Add'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
