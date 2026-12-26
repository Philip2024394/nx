'use client';

/**
 * Client-side helper for `/demo/chat-starter`. Lists a few mock
 * participants and, on tap, writes a 'personal' ConversationDescriptor
 * to sessionStorage, then navigates into the shared NEX chat.
 *
 * Mock participants are defined inline because this is a demonstration
 * entry point; a production surface would resolve participants from the
 * user directory. This file performs no I/O outside sessionStorage.
 */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  buildPersonalConversation,
  saveConversation,
} from '@/lib/demo/conversation-types';

interface MockParticipant {
  id: string;
  displayName: string;
  handle: string;
  profileImage: string;
  blurb: string;
  /**
   * When true the resulting personal conversation opts into the NEX
   * payment safety notice. Use for any persona where money is going to
   * be discussed (shop owner, service provider, marketplace seller).
   */
  paymentInvolved?: boolean;
}

const PARTICIPANTS: MockParticipant[] = [
  {
    id: 'u_sam',
    displayName: 'Sam Patel',
    handle: '@sampatel',
    profileImage:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&q=60',
    blurb: 'Friend — chat about the weekend plans.',
  },
  {
    id: 'u_zara',
    displayName: 'Zara Okafor',
    handle: '@zaraok',
    profileImage:
      'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&q=60',
    blurb: 'Family — quick catch-up.',
  },
  {
    id: 'u_dev',
    displayName: 'Devon Lee',
    handle: '@devlee',
    profileImage:
      'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&q=60',
    blurb: 'Customer — follow-up question on an order.',
  },
  {
    id: 'u_shop_mila',
    displayName: 'Mila · Blue Door Ceramics',
    handle: '@bluedoorceramics',
    profileImage:
      'https://images.unsplash.com/photo-1526178613658-3f1622045557?w=200&q=60',
    blurb: 'Shop owner — chat about buying a piece (payment notice shown).',
    paymentInvolved: true,
  },
];

export function ChatStarterClient() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  function openChatWith(participant: MockParticipant) {
    setBusy(participant.id);
    const descriptor = buildPersonalConversation(
      {
        id: participant.id,
        displayName: participant.displayName,
        handle: participant.handle,
        profileImage: participant.profileImage,
      },
      { showPaymentSafetyNotice: participant.paymentInvolved === true },
    );
    saveConversation(descriptor);
    router.push(`/demo/chat/${descriptor.conversationId}`);
  }

  return (
    <ul className="mt-6 space-y-3" data-testid="personal-participants">
      {PARTICIPANTS.map((p) => (
        <li key={p.id}>
          <button
            type="button"
            onClick={() => openChatWith(p)}
            disabled={busy !== null}
            data-testid={`start-personal-chat-${p.id}`}
            className="flex w-full items-center gap-3 rounded-2xl border border-ink-100 bg-white px-4 py-3 text-left transition hover:border-brand-500/60 hover:shadow-[0_8px_24px_rgba(10,11,16,0.08)] disabled:opacity-60"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={p.profileImage}
              alt=""
              className="h-10 w-10 flex-none rounded-full border border-ink-100 object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-ink-900">
                {p.displayName}
              </div>
              <div className="text-xs text-ink-500">
                {p.handle} · {p.blurb}
              </div>
            </div>
            <span
              aria-hidden
              className="rounded-full bg-brand-500 px-3 py-1 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(255,114,0,0.3)]"
            >
              Start chat →
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
