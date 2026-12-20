'use client';

/**
 * Status Manager — client-side interactive layer.
 *
 * Receives a pre-authenticated snapshot from the Server Component page
 * and exposes:
 *   • Two sections: Active and Expired — always separated, because the
 *     owner needs to tell live rows from history at a glance.
 *   • Per-row: caption/background preview, lifecycle badge, viewer count,
 *     createdAt, expiresAt, and two actions (View viewers / Delete).
 *   • Inline confirm-before-delete dialog (chassis-contained — no OS
 *     `confirm()` which escapes any frame).
 *   • `StatusViewersList` overlay opened by the View-viewers button.
 *   • Clear loading / empty / error states.
 *
 * Authorization properties this file preserves (does NOT enforce — the
 * server does; this file merely cannot bypass them):
 *   • `/api/statuses/:id/viewers` returns 403 unless the caller IS the
 *     owner. We only ever open it for ids we received from the server
 *     snapshot — which is scoped to the current visitor — so 403 should
 *     never happen in normal use, but we still render the error if the
 *     server returns one.
 *   • `/api/statuses/:id` DELETE returns 403 unless the caller IS the
 *     owner. Same scope invariant.
 *   • No code path here lets a URL query param, body field, or admin
 *     override address another owner's rows.
 */

import { useState } from 'react';
import type { Status } from '@/lib/types';
import { deleteStatus } from '@/lib/status/client';
import StatusViewersList from '@/components/status/StatusViewersList';

export type StatusManagerClientProps = {
  initial: { active: Status[]; expired: Status[] } | null;
  error: { kind: 'user_not_found' } | { kind: 'load_failed'; message: string } | null;
  viewerIdentity: { userId: string; nexId: string; displayName: string } | null;
};

type ActionError = { statusId: string; code: string; status: number } | null;

function formatTime(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso;
  const d = new Date(t);
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

function relativeFuture(iso: string, now: number = Date.now()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const ms = t - now;
  if (ms <= 0) return 'now';
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `in ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `in ${hrs}h ${mins - hrs * 60}m`;
  const days = Math.floor(hrs / 24);
  return `in ${days}d`;
}

function relativePast(iso: string, now: number = Date.now()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const ms = now - t;
  if (ms < 60_000) return 'just now';
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function previewBg(st: Status): string {
  return st.media.backgroundColor ?? '#1e3a8a';
}

export default function StatusManagerClient({
  initial,
  error,
  viewerIdentity,
}: StatusManagerClientProps) {
  // Local mutable snapshots so deletes remove rows immediately.
  const [active, setActive] = useState<Status[]>(initial?.active ?? []);
  const [expired, setExpired] = useState<Status[]>(initial?.expired ?? []);

  // UI state
  const [viewersFor, setViewersFor] = useState<string | null>(null);
  const [confirmFor, setConfirmFor] = useState<Status | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<ActionError>(null);

  // ────────────────────────────── Error state ──────────────────────────────
  if (error) {
    return (
      <div className="min-h-screen bg-ink-900 text-white p-6">
        <h1 className="text-xl font-semibold mb-2">Status Manager</h1>
        <div
          role="alert"
          className="rounded-lg bg-red-500/15 border border-red-500/30 px-3 py-2 text-sm text-red-200"
        >
          <div className="font-semibold">Couldn&apos;t load your statuses</div>
          <div className="text-xs text-red-200/80 mt-0.5">
            {error.kind === 'user_not_found'
              ? 'Your account record could not be resolved for this session.'
              : `Server-side load failed: ${error.message}`}
          </div>
        </div>
      </div>
    );
  }

  const totalCount = active.length + expired.length;

  async function doDelete(statusId: string) {
    setDeletingId(statusId);
    setActionErr(null);
    const res = await deleteStatus(statusId);
    setDeletingId(null);
    if (!res.ok) {
      setActionErr({ statusId, code: res.code, status: res.status });
      return;
    }
    // Server confirmed soft-delete. Drop the row from whichever local
    // bucket owned it. We intentionally do NOT re-fetch — the fresh
    // SSR snapshot will be re-generated on next navigation.
    setActive((xs) => xs.filter((s) => s.id !== statusId));
    setExpired((xs) => xs.filter((s) => s.id !== statusId));
    setConfirmFor(null);
  }

  return (
    <div className="min-h-screen bg-ink-900 text-white">
      {/* Header */}
      <header className="px-6 pt-6 pb-4 border-b border-white/10 sticky top-0 bg-ink-900/95 backdrop-blur z-10">
        <div className="flex items-baseline justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-xl font-semibold">Status Manager</h1>
            <div className="text-[11px] uppercase tracking-wide text-white/50 mt-0.5">
              dev · owner view
            </div>
          </div>
          {viewerIdentity && (
            <div className="text-xs text-white/60 text-right">
              <div className="font-medium text-white/80">{viewerIdentity.displayName}</div>
              <div className="font-mono">{viewerIdentity.nexId}</div>
            </div>
          )}
        </div>
        <div className="text-xs text-white/50 mt-3 leading-relaxed max-w-prose">
          Expired statuses remain visible here so you can review them and their
          viewers. They are <em>not</em> reachable through the normal feed or a
          direct link for anyone else — the server returns{' '}
          <code className="text-white/70">status_expired</code> for every
          non-owner request.
        </div>
      </header>

      {/* Body */}
      <main className="px-6 py-6 space-y-8 max-w-3xl">
        {actionErr && (
          <div
            role="alert"
            className="rounded-lg bg-red-500/15 border border-red-500/30 px-3 py-2 text-sm text-red-200"
          >
            <div className="font-semibold">Delete failed</div>
            <div className="text-xs text-red-200/80 mt-0.5">
              Server returned {actionErr.status} ({actionErr.code}) for status{' '}
              <span className="font-mono">{actionErr.statusId.slice(0, 10)}…</span>
            </div>
          </div>
        )}

        {/* Empty state when both buckets are empty */}
        {totalCount === 0 ? (
          <div className="rounded-lg bg-white/5 border border-white/10 px-6 py-10 text-center">
            <div className="text-sm font-medium text-white/80">No statuses yet</div>
            <div className="text-xs text-white/50 mt-1.5 leading-snug">
              Post one from the playground at{' '}
              <code className="text-white/70">/dev/status-playground</code>, then
              come back here to manage it.
            </div>
          </div>
        ) : (
          <>
            {/* Active section */}
            <section>
              <SectionHeader
                title="Active"
                count={active.length}
                accent="emerald"
              />
              {active.length === 0 ? (
                <div className="mt-2 text-xs text-white/50 italic">
                  You have no active statuses right now.
                </div>
              ) : (
                <ul className="mt-3 space-y-2">
                  {active.map((st) => (
                    <StatusRow
                      key={st.id}
                      status={st}
                      kind="active"
                      deleting={deletingId === st.id}
                      onViewViewers={() => setViewersFor(st.id)}
                      onDelete={() => setConfirmFor(st)}
                    />
                  ))}
                </ul>
              )}
            </section>

            {/* Expired section */}
            <section>
              <SectionHeader
                title="Expired"
                count={expired.length}
                accent="amber"
              />
              {expired.length === 0 ? (
                <div className="mt-2 text-xs text-white/50 italic">
                  Nothing expired. Statuses that pass their 24h TTL appear here
                  for your eyes only.
                </div>
              ) : (
                <ul className="mt-3 space-y-2">
                  {expired.map((st) => (
                    <StatusRow
                      key={st.id}
                      status={st}
                      kind="expired"
                      deleting={deletingId === st.id}
                      onViewViewers={() => setViewersFor(st.id)}
                      onDelete={() => setConfirmFor(st)}
                    />
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>

      {/* Confirm-delete dialog — chassis-contained, not OS confirm() */}
      {confirmFor && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-title"
          className="fixed inset-0 z-[70] grid place-items-center bg-black/60 px-4"
        >
          <div className="w-full max-w-sm rounded-xl bg-ink-800 border border-white/10 p-5 shadow-xl">
            <div id="confirm-delete-title" className="text-sm font-semibold">
              Delete this status?
            </div>
            <div className="text-xs text-white/60 mt-1.5 leading-snug">
              This is a soft delete: the record is kept in the store with
              <code className="text-white/70"> lifecycle=&apos;deleted&apos;</code>{' '}
              and will stop appearing anywhere — including this manager.
            </div>
            <div
              className="mt-3 rounded bg-white/5 border border-white/10 p-3 text-xs text-white/70"
              style={{ backgroundColor: previewBg(confirmFor) }}
            >
              <div className="text-white/90 line-clamp-2">
                {confirmFor.caption || <em className="text-white/40">No caption</em>}
              </div>
              <div className="text-[10px] text-white/70 mt-1">
                {confirmFor.id}
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={() => setConfirmFor(null)}
                className="px-3 py-1.5 rounded bg-white/10 text-sm hover:bg-white/15"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void doDelete(confirmFor.id)}
                disabled={deletingId === confirmFor.id}
                className="px-3 py-1.5 rounded bg-red-500 text-sm font-semibold hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deletingId === confirmFor.id ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Viewers overlay — the existing owner-guarded component */}
      {viewersFor && (
        <StatusViewersList
          statusId={viewersFor}
          onClose={() => setViewersFor(null)}
        />
      )}
    </div>
  );
}

function SectionHeader({
  title,
  count,
  accent,
}: {
  title: string;
  count: number;
  accent: 'emerald' | 'amber';
}) {
  const ring =
    accent === 'emerald'
      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
      : 'bg-amber-500/15 border-amber-500/30 text-amber-200';
  return (
    <div className="flex items-center gap-2">
      <h2 className="text-sm font-semibold">{title}</h2>
      <span
        className={`inline-flex items-center justify-center min-w-[1.5rem] h-5 px-1.5 rounded-full text-[11px] font-medium border ${ring}`}
      >
        {count}
      </span>
    </div>
  );
}

function StatusRow({
  status,
  kind,
  deleting,
  onViewViewers,
  onDelete,
}: {
  status: Status;
  kind: 'active' | 'expired';
  deleting: boolean;
  onViewViewers: () => void;
  onDelete: () => void;
}) {
  const bg = previewBg(status);
  const kindPill =
    kind === 'active'
      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/30'
      : 'bg-amber-500/20 text-amber-200 border-amber-500/30';

  return (
    <li className="rounded-lg bg-white/5 border border-white/10 overflow-hidden">
      <div className="flex gap-3 p-3">
        {/* Thumbnail */}
        <div
          className="w-16 h-24 rounded flex-shrink-0 grid place-items-center text-center px-2 overflow-hidden"
          style={{ backgroundColor: bg }}
          aria-hidden
        >
          <span className="text-white text-[10px] leading-tight line-clamp-5">
            {status.caption || '—'}
          </span>
        </div>
        {/* Meta */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded border ${kindPill}`}
            >
              {kind}
            </span>
            <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-white/10 border border-white/20 text-white/70">
              {status.audience}
            </span>
            {status.media.kind !== 'text' && (
              <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-white/10 border border-white/20 text-white/70">
                {status.media.kind}
              </span>
            )}
          </div>
          <div className="text-sm text-white/90 mt-1 line-clamp-2">
            {status.caption || <em className="text-white/40">No caption</em>}
          </div>
          <div className="text-[11px] text-white/50 mt-1 space-y-0.5">
            <div>
              <strong className="font-semibold text-white/70">{status.viewerCount}</strong>{' '}
              {status.viewerCount === 1 ? 'viewer' : 'viewers'} ·{' '}
              posted {relativePast(status.publishedAt ?? status.createdAt)}
            </div>
            <div>
              {kind === 'active'
                ? `expires ${relativeFuture(status.expiresAt)}`
                : `expired ${relativePast(status.expiresAt)}`}{' '}
              <span className="text-white/30">· {formatTime(status.expiresAt)}</span>
            </div>
          </div>
        </div>
      </div>
      {/* Actions */}
      <div className="flex justify-end gap-2 border-t border-white/10 px-3 py-2 bg-black/20">
        <button
          type="button"
          onClick={onViewViewers}
          className="px-3 py-1.5 rounded bg-white/10 text-xs hover:bg-white/15"
        >
          View viewers
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={deleting}
          className="px-3 py-1.5 rounded bg-red-500/80 text-xs font-semibold hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {deleting ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </li>
  );
}
