'use client';

/**
 * NEX Live — Connect-request button for use on creator profiles and
 * post deep-links. Sends a 72-hour request via /api/live/connect. The
 * button MUST NOT create a contact — it only opens a request.
 */
import { useState, useTransition } from 'react';

interface Props {
  recipientUserId: string;
  sourcePostId?: string | null;
  isClaimed: boolean;
}

export function ConnectButton({ recipientUserId, sourcePostId = null, isClaimed }: Props) {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showComposer, setShowComposer] = useState(false);
  const [message, setMessage] = useState('');
  const [pending, startTransition] = useTransition();

  function submit() {
    if (!isClaimed || pending) return;
    startTransition(async () => {
      setError(null);
      const r = await fetch('/api/live/connect', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          recipientUserId,
          sourcePostId,
          message: message.trim() || null,
        }),
      });
      const j = await r.json();
      if (r.ok && j.ok) { setSent(true); setShowComposer(false); return; }
      if (j.error === 'duplicate_pending') {
        setError('A request is already pending — expires 72h from the first send.');
      } else if (j.error === 'blocked') {
        setError('This user cannot be contacted.');
      } else if (j.error === 'self') {
        setError("You can't send a request to yourself.");
      } else if (j.error === 'not_claimed') {
        setError('Claim your account to send a Connect request.');
      } else {
        setError(j.error ?? 'request_failed');
      }
    });
  }

  if (sent) {
    return (
      <div className="rounded-full bg-emerald-50 px-4 py-2 text-sm text-emerald-700" role="status">
        Request sent — 72h to reply.
      </div>
    );
  }

  if (!showComposer) {
    return (
      <button
        type="button"
        onClick={() => setShowComposer(true)}
        disabled={!isClaimed}
        className="rounded-full bg-gray-900 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        Connect
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-gray-200 p-3">
      <label className="block text-xs font-medium text-gray-700">
        Add a short note (optional, 280 chars)
      </label>
      <textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        maxLength={280}
        rows={3}
        className="rounded-lg border border-gray-300 p-2 text-sm focus:border-gray-900 focus:outline-none"
        placeholder="Say hi…"
      />
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setShowComposer(false)} className="rounded-full px-3 py-1.5 text-sm text-gray-600">Cancel</button>
        <button type="button" onClick={submit} disabled={pending} className="rounded-full bg-gray-900 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
          {pending ? 'Sending…' : 'Send request'}
        </button>
      </div>
      <p className="text-[11px] text-gray-500">
        Sending this does not add anyone to your contacts. Only acceptance creates a contact.
      </p>
    </div>
  );
}
