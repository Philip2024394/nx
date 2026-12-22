'use client';

/**
 * NEX Live — "More" menu.
 *
 * Owner-sealed actions:
 *   - Save / Remove from saved
 *   - Not interested
 *   - Report post
 *   - Block creator
 *   - Hide creator's content   (surfaces via not-interested with target)
 */
import { useState } from 'react';
import type { FeedPostView, FeedReportReason } from '@/lib/live/types';

interface Props {
  item: FeedPostView;
  open: boolean;
  isClaimed: boolean;
  onClose: () => void;
  onChange?: (patch: Partial<FeedPostView['viewerState']>) => void;
}

const REPORT_REASONS: Array<{ value: FeedReportReason; label: string }> = [
  { value: 'spam', label: 'Spam' },
  { value: 'harassment', label: 'Harassment or hate' },
  { value: 'nudity', label: 'Nudity or sexual' },
  { value: 'violence', label: 'Violence or dangerous' },
  { value: 'illegal', label: 'Illegal' },
  { value: 'self_harm', label: 'Self-harm' },
  { value: 'misinformation', label: 'Misinformation' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'other', label: 'Other' },
];

export function MoreMenu({ item, open, isClaimed, onClose, onChange }: Props) {
  const [stage, setStage] = useState<'root' | 'report'>('root');
  const [saved, setSaved] = useState(item.viewerState.saved);
  const [blocked, setBlocked] = useState(item.viewerState.blockedByMe);
  const [reportSent, setReportSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function toggleSave() {
    if (!isClaimed || busy) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/live/posts/${item.post.id}/save`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ value: !saved }),
      });
      const j = await r.json();
      if (r.ok && j.ok) { setSaved(j.saved); onChange?.({ saved: j.saved }); }
    } finally { setBusy(false); }
  }

  async function markNotInterested() {
    if (!isClaimed || busy) return;
    setBusy(true);
    try {
      await fetch(`/api/live/posts/${item.post.id}/not-interested`, { method: 'POST' });
      onChange?.({ notInterested: true });
      onClose();
    } finally { setBusy(false); }
  }

  async function toggleBlock() {
    if (!isClaimed || busy) return;
    setBusy(true);
    try {
      const r = await fetch('/api/live/block', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ blockedUserId: item.creator.userId, value: !blocked }),
      });
      const j = await r.json();
      if (r.ok && j.ok) { setBlocked(j.blocked); onChange?.({ blockedByMe: j.blocked }); }
    } finally { setBusy(false); }
  }

  async function submitReport(reason: FeedReportReason) {
    if (!isClaimed || busy) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/live/posts/${item.post.id}/report`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason, context: null }),
      });
      const j = await r.json();
      if (r.ok && j.ok) { setReportSent(true); onChange?.({ reportedByMe: true }); }
    } finally { setBusy(false); }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end" role="dialog" aria-label="More actions">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/40" />
      <div className="relative z-10 w-full rounded-t-2xl bg-white text-gray-900 shadow-2xl">
        <div className="mx-auto h-1 w-10 rounded-full bg-gray-300 my-2" />
        {stage === 'root' && (
          <ul className="divide-y divide-gray-100 pb-2">
            <li>
              <button type="button" onClick={toggleSave} disabled={!isClaimed || busy} className="flex w-full items-center justify-between px-5 py-4 text-left text-base disabled:opacity-50">
                <span>{saved ? 'Remove from saved' : 'Save'}</span>
              </button>
            </li>
            <li>
              <button type="button" onClick={markNotInterested} disabled={!isClaimed || busy} className="flex w-full items-center justify-between px-5 py-4 text-left text-base disabled:opacity-50">
                <span>Not interested</span>
              </button>
            </li>
            <li>
              <button type="button" onClick={() => setStage('report')} disabled={!isClaimed || busy} className="flex w-full items-center justify-between px-5 py-4 text-left text-base disabled:opacity-50">
                <span>Report post</span>
              </button>
            </li>
            <li>
              <button type="button" onClick={toggleBlock} disabled={!isClaimed || busy} className="flex w-full items-center justify-between px-5 py-4 text-left text-base text-red-600 disabled:opacity-50">
                <span>{blocked ? 'Unblock creator' : 'Block creator'}</span>
              </button>
            </li>
          </ul>
        )}
        {stage === 'report' && (
          <div className="pb-2">
            {reportSent ? (
              <div className="px-5 py-6 text-sm text-gray-700">
                Thanks — the report has been sent to moderation.
                <div className="mt-3">
                  <button type="button" onClick={onClose} className="rounded-full bg-gray-900 px-4 py-2 text-sm font-semibold text-white">Done</button>
                </div>
              </div>
            ) : (
              <>
                <div className="px-5 py-3 text-sm font-semibold">Why are you reporting this?</div>
                <ul className="divide-y divide-gray-100">
                  {REPORT_REASONS.map((r) => (
                    <li key={r.value}>
                      <button type="button" disabled={busy} onClick={() => submitReport(r.value)} className="flex w-full items-center justify-between px-5 py-3 text-left text-sm disabled:opacity-50">
                        <span>{r.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
        {!isClaimed && (
          <div className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500">
            Claim your account to use these actions.
          </div>
        )}
      </div>
    </div>
  );
}
