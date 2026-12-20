'use client';

/**
 * StatusViewersList — owner-only overlay showing who viewed a status.
 *
 * Fetches `GET /api/statuses/:id/viewers` on mount and lists each
 * viewer with their identity + last-viewed time. Guest viewers
 * (`viewerState: 'guest'`) are badged so the owner can tell them
 * apart. The server returns 403 for non-owners — in that case we
 * render a terse "not authorised" message and expose the status code
 * so parent UIs can distinguish a real permission denial from a
 * transport error.
 *
 * Chassis-containment follows the preview-mode rule: `absolute` when
 * previewed inside the landing phone mock, `fixed` on the live route.
 */

import { useEffect, useState } from 'react';
import Avatar from '@/components/Avatar';
import { usePreviewMode } from '@/lib/preview-mode';
import { listStatusViewers, type StatusViewerRow } from '@/lib/status/client';

export type StatusViewersListProps = {
  statusId: string;
  onClose: () => void;
};

function relativeTime(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const ms = Date.now() - t;
  if (ms < 60_000) return 'just now';
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `${days}d`;
}

export default function StatusViewersList({ statusId, onClose }: StatusViewersListProps) {
  const { preview } = usePreviewMode();
  const [rows, setRows] = useState<StatusViewerRow[] | null>(null);
  const [count, setCount] = useState<number>(0);
  const [err, setErr] = useState<{ code: string; status: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await listStatusViewers(statusId);
      if (cancelled) return;
      if (!result.ok) {
        setErr({ code: result.code, status: result.status });
        return;
      }
      setRows(result.data.viewers);
      setCount(result.data.count);
    })();
    return () => {
      cancelled = true;
    };
  }, [statusId]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Status viewers"
      className={`${preview ? 'absolute' : 'fixed'} inset-0 z-[60] bg-ink-900/95 flex flex-col text-white`}
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-4 pb-3 border-b border-white/10">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-9 h-9 grid place-items-center rounded-full hover:bg-white/10"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <div className="flex-1">
          <div className="text-sm font-semibold">Viewers</div>
          <div className="text-[11px] text-white/60">
            {rows === null && !err ? 'Loading…' : err ? '' : `${count} ${count === 1 ? 'person' : 'people'}`}
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto">
        {err && (
          <div className="p-6 text-center text-sm text-white/70">
            {err.status === 403
              ? 'Only the status owner can see this list.'
              : `Couldn't load viewers (${err.status} ${err.code}).`}
          </div>
        )}
        {!err && rows !== null && rows.length === 0 && (
          <div className="p-6 text-center text-sm text-white/60">
            No one has viewed this status yet.
          </div>
        )}
        {!err && rows && rows.length > 0 && (
          <ul className="divide-y divide-white/5">
            {rows.map((v) => (
              <li key={v.userId} className="flex items-center gap-3 px-4 py-3">
                <Avatar name={v.displayName} src={v.profileImage} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium truncate">
                      {v.displayName || v.nexId}
                    </span>
                    {v.viewerState === 'guest' && (
                      <span className="text-[9px] uppercase tracking-wide bg-white/10 border border-white/20 rounded-full px-1.5 py-0.5 text-white/70">
                        guest
                      </span>
                    )}
                    {v.viewerState === 'deleted' && (
                      <span className="text-[9px] uppercase tracking-wide bg-red-500/20 border border-red-500/30 rounded-full px-1.5 py-0.5 text-red-200">
                        removed
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-white/50 truncate">
                    {v.nexId}
                  </div>
                </div>
                <div className="text-[11px] text-white/50 whitespace-nowrap">
                  {relativeTime(v.lastViewedAt)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
