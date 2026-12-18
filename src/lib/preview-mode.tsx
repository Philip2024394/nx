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

type PreviewModeValue = {
  preview: boolean;
};

const PreviewModeContext = createContext<PreviewModeValue>({ preview: false });

export function PreviewModeProvider({
  preview,
  children,
}: {
  preview: boolean;
  children: ReactNode;
}) {
  return (
    <PreviewModeContext.Provider value={{ preview }}>
      {children}
    </PreviewModeContext.Provider>
  );
}

export function usePreviewMode(): PreviewModeValue {
  return useContext(PreviewModeContext);
}
