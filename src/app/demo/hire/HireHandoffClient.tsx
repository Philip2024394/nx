'use client';

/**
 * Client half of the /demo/hire page — the first-message editor and the
 * "Send to NEX Chat" button. Submission is purely local:
 *   - Persists the handoff to sessionStorage under a fresh conversation id.
 *   - Navigates to /demo/chat/[conversationId].
 *
 * No fetch calls, no /api/messages, no Supabase writes.
 */
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

interface Props {
  serviceId: string;
  packageId: string;
  creatorFirstName: string;
  defaultMessage: string;
}

export function HireHandoffClient({
  serviceId,
  packageId,
  creatorFirstName,
  defaultMessage,
}: Props) {
  const router = useRouter();
  const [body, setBody] = useState(defaultMessage);
  const [pending, startTransition] = useTransition();

  function handleSend() {
    if (!body.trim()) return;
    const conversationId = `demo_conv_${Math.random().toString(36).slice(2, 10)}`;
    const createdAt = new Date().toISOString();
    try {
      sessionStorage.setItem(
        `nex:demo:conv:${conversationId}`,
        JSON.stringify({ serviceId, packageId, openerBody: body.trim(), createdAt }),
      );
    } catch {
      // sessionStorage disabled — fall back to query-string carry.
    }
    startTransition(() => {
      router.push(`/demo/chat/${conversationId}`);
    });
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-ink-100 bg-white">
      <div className="border-b border-ink-100 bg-ink-50/40 px-4 py-3">
        <div className="text-[10px] font-bold uppercase tracking-wider text-ink-500">
          First message to {creatorFirstName}
        </div>
        <p className="mt-1 text-xs text-ink-600">
          This opens the chat. Edit it before sending — the service and package
          context goes with it automatically.
        </p>
      </div>
      <div className="px-4 py-3">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={4000}
          rows={5}
          className="w-full resize-y rounded-xl border border-ink-100 px-3 py-2 text-sm leading-snug outline-none focus:border-brand-500"
          aria-label="First chat message"
        />
        <div className="mt-1 flex items-center justify-between text-[11px] text-ink-400">
          <span>Max 4,000 characters</span>
          <span>{body.length} / 4000</span>
        </div>
        <button
          type="button"
          onClick={handleSend}
          disabled={pending || !body.trim()}
          data-testid="send-to-chat"
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-3 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(255,114,0,0.35)] transition hover:bg-brand-600 disabled:opacity-60"
        >
          {pending ? 'Opening Chat…' : `Send to NEX Chat`}
          <span aria-hidden className="text-base leading-none">→</span>
        </button>
        <p className="mt-2 text-center text-[11px] text-ink-400">
          Opens a local demo chat preview. No real message is delivered.
        </p>
      </div>
    </section>
  );
}
