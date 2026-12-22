'use client';

/**
 * BlockReportMenu — conversation-level moderation dropdown.
 *
 * Exposes three actions tied to the current conversation:
 *   - Block  (sets conversation.status = 'blocked')
 *   - Unblock (flips back to 'accepted')
 *   - Report (opens a short form; posts to /api/reports)
 *
 * Block/Unblock piggybacks on the existing PATCH /api/conversations/:id/status
 * endpoint. That endpoint is owner-only by design, so the menu shows the
 * Block/Unblock entries ONLY when the viewer owns the conversation
 * (`viewerIsOwner`). Non-owners still get the Report path.
 *
 * Remove-from-home-screen is a device-level concern: there is no
 * server-side "remove conversation" because conversations are not
 * attached to a device catalogue. The menu surfaces a client-only
 * callback (`onRemoveFromHome`) which the host surface wires to its
 * local visibility state.
 */

import { useEffect, useRef, useState } from 'react';
import { submitReport, type AbuseReason } from '@/lib/chat/client';

const REASONS: { value: AbuseReason; label: string }[] = [
  { value: 'spam', label: 'Spam' },
  { value: 'harassment', label: 'Harassment or threats' },
  { value: 'inappropriate', label: 'Inappropriate content' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'other', label: 'Other' },
];

export default function BlockReportMenu({
  conversationId,
  subjectUserId,
  subjectDisplayName,
  viewerIsOwner,
  currentStatus,
  onStatusChange,
  onRemoveFromHome,
  onClose,
}: {
  conversationId: string;
  subjectUserId: string;
  subjectDisplayName: string;
  viewerIsOwner: boolean;
  currentStatus: 'pending' | 'accepted' | 'declined' | 'blocked';
  onStatusChange: (next: 'accepted' | 'blocked') => void | Promise<void>;
  onRemoveFromHome?: () => void;
  onClose: () => void;
}) {
  const [stage, setStage] = useState<'menu' | 'report'>('menu');
  const [reason, setReason] = useState<AbuseReason>('spam');
  const [context, setContext] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose(); }
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDocClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDocClick);
    };
  }, [onClose]);

  async function handleReport() {
    if (submitting) return;
    setSubmitting(true);
    const res = await submitReport({
      subjectUserId,
      reason,
      context: context.slice(0, 500),
      conversationId,
    });
    setSubmitting(false);
    if (res.ok) {
      setNotice(`Report submitted. ID: ${res.data.report.id.slice(0, 10)}…`);
      setTimeout(onClose, 1200);
    } else {
      setNotice(`Could not submit report (${res.code}).`);
    }
  }

  return (
    <div
      ref={rootRef}
      role="menu"
      aria-label={`Moderation actions for ${subjectDisplayName}`}
      className="w-[280px] bg-white border border-ink-200 rounded-lg shadow-lg overflow-hidden"
    >
      {stage === 'menu' && (
        <div className="flex flex-col py-1">
          {viewerIsOwner && currentStatus !== 'blocked' && (
            <MenuItem
              destructive
              label="Block"
              onClick={async () => { await onStatusChange('blocked'); onClose(); }}
            />
          )}
          {viewerIsOwner && currentStatus === 'blocked' && (
            <MenuItem
              label="Unblock"
              onClick={async () => { await onStatusChange('accepted'); onClose(); }}
            />
          )}
          <MenuItem label="Report" onClick={() => setStage('report')} />
          {onRemoveFromHome && (
            <MenuItem label="Remove from home screen" onClick={() => { onRemoveFromHome(); onClose(); }} />
          )}
        </div>
      )}
      {stage === 'report' && (
        <div className="p-3 flex flex-col gap-2">
          <div className="text-sm font-semibold text-ink-900">Report {subjectDisplayName}</div>
          <label className="text-xs text-ink-700">
            Reason
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as AbuseReason)}
              className="mt-1 block w-full text-sm border border-ink-200 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          <label className="text-xs text-ink-700">
            What happened? (optional, max 500 chars)
            <textarea
              value={context}
              onChange={(e) => setContext(e.target.value.slice(0, 500))}
              rows={3}
              className="mt-1 block w-full text-sm border border-ink-200 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </label>
          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              onClick={() => setStage('menu')}
              className="text-xs px-2 py-1 rounded text-ink-600 hover:bg-ink-100"
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleReport}
              disabled={submitting}
              className="text-xs px-2 py-1 rounded bg-brand-500 hover:bg-brand-600 disabled:bg-ink-300 text-white"
            >
              {submitting ? 'Submitting…' : 'Submit report'}
            </button>
          </div>
        </div>
      )}
      {notice && (
        <div role="status" aria-live="polite" className="px-3 py-1.5 text-[11px] text-ink-600 border-t border-ink-100 bg-ink-50">
          {notice}
        </div>
      )}
    </div>
  );
}

function MenuItem({ label, onClick, destructive = false }: { label: string; onClick: () => void; destructive?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`text-left px-3 py-2 text-sm hover:bg-ink-50 focus:outline-none focus:bg-ink-50 ${destructive ? 'text-red-700' : 'text-ink-900'}`}
    >
      {label}
    </button>
  );
}
