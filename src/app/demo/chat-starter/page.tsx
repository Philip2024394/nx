/**
 * /demo/chat-starter — personal-conversation entry point.
 *
 * The shared NEX chat at `/demo/chat/[conversationId]` supports two
 * conversation kinds: 'personal' and 'hire'. The Hire entry paths live
 * elsewhere (CreatorFooterCard, HireHandoffClient). This page exists so
 * ordinary person-to-person conversations have a reachable entry point
 * for demonstration and for the Playwright suite — it proves the chat
 * surface renders correctly WITHOUT a HireIntake.
 *
 * Storage honesty: this page writes a ConversationDescriptor to
 * sessionStorage and navigates to the chat. Messages are not persisted.
 * Nothing is written to Supabase or any server-backed store.
 */
import type { Metadata } from 'next';
import { ChatStarterClient } from './ChatStarterClient';

export const metadata: Metadata = {
  title: 'Start a personal chat · NEX demo',
};

export default function ChatStarterPage() {
  return (
    <main className="min-h-screen bg-ink-50">
      <div className="mx-auto max-w-xl px-4 py-10">
        <h1 className="text-2xl font-bold text-ink-900">
          Start a personal chat
        </h1>
        <p className="mt-2 text-sm text-ink-600">
          Demo-only entry point for an ordinary conversation inside the
          shared NEX chat. No Hire brief. No payment safety notice. Just
          two people talking.
        </p>
        <ChatStarterClient />
      </div>
    </main>
  );
}
