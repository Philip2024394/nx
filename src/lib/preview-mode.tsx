'use client';

/**
 * Preview-mode context.
 *
 * The public landing page (`/`) renders the real `PersonalDestination`
 * component inside a marketing iPhone chassis so visitors see the
 * actual NEX application — not a stylised approximation.
 *
 * To avoid the landing preview mutating production data (sending real
 * messages against Alex's seed account, adding items to a basket,
 * submitting a quote request, replying to a connection invitation,
 * etc.) the preview is rendered under `<PreviewModeProvider preview>`.
 *
 * Every write-capable action handler inside `PersonalDestination` must
 * read `usePreviewMode()` and early-return when `preview === true`,
 * BEFORE any `fetch()` POST / PATCH / DELETE or IndexedDB write runs.
 * Read fetches (conversations / presence / basket GETs) are also
 * skipped so the landing preview is fully self-contained and never
 * makes network calls from a visitor arriving at `/`.
 *
 * Owner rule (2026-12-18): "Do not merely hide buttons while leaving
 * their actions operational." The guard must live at the action
 * boundary, not just hide UI.
 *
 * Default context value is `preview: false`, so the real `/[slug]`
 * route — which does NOT wrap its render in the provider — is
 * completely unaffected.
 */
import { createContext, useContext, type ReactNode } from 'react';

/**
 * Scripted message row used only by the landing-page hero preview.
 *
 * Same shape as the real `Message` type (`src/lib/types.ts`) so no new
 * schema is introduced — the ChatView just seeds its initial state
 * from this array instead of fetching from the server/device. See
 * `ChatView` in `PersonalDestination.tsx` for the single consumer.
 *
 * `senderUserId` must match either the viewing visitor's id (→ right-
 * aligned "mine" bubble) or any other id (→ left-aligned incoming
 * bubble). The displayed sender name comes from `owner.displayName`
 * (via the real BubbleShell), so point incoming messages at the
 * destination owner for them to label correctly.
 */
export type ScriptedMessage = {
  id: string;
  senderUserId: string;
  body: string;
  createdAt: string;
};

type PreviewModeValue = {
  preview: boolean;
  /**
   * Optional pre-seeded conversation. When present AND `preview` is
   * true, the chat view renders these messages as the initial state —
   * no network, no device read, no writes. Only consumed by the
   * landing-page hero mock so visitors immediately see a friends-and-
   * family conversation in the real NEX chat UI.
   *
   * Undefined on the live `/[slug]` route and on every other preview
   * variant (shop / profile / about) → zero behaviour change there.
   */
  scriptedMessages?: ScriptedMessage[];
};

const PreviewModeContext = createContext<PreviewModeValue>({ preview: false });

export function PreviewModeProvider({
  preview,
  scriptedMessages,
  children,
}: {
  preview: boolean;
  scriptedMessages?: ScriptedMessage[];
  children: ReactNode;
}) {
  return (
    <PreviewModeContext.Provider value={{ preview, scriptedMessages }}>
      {children}
    </PreviewModeContext.Provider>
  );
}

export function usePreviewMode(): PreviewModeValue {
  return useContext(PreviewModeContext);
}
