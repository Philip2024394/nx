'use client';
/**
 * HomeContactsLauncher — floating top-right pill that opens ContactsDrawer
 * from the main home screen. Mirrors the inbox header button so users can
 * reach their saved people without first opening the inbox.
 *
 * Deliberately a small, focused client component: keeps the home page
 * itself a server component, and reuses the existing drawer unchanged.
 *
 * Also owns a tiny unread dot via ContactsUnreadDot — bumps its refreshKey
 * every time the drawer closes so Accept/Decline inside the drawer clears
 * the dot immediately.
 */
import { useState } from 'react';
import ContactsDrawer from './ContactsDrawer';
import ContactsUnreadDot from './ContactsUnreadDot';

export default function HomeContactsLauncher() {
  const [open, setOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  function handleClose() {
    setOpen(false);
    setRefreshKey((k) => k + 1);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open contacts"
        title="Contacts"
        className="fixed top-4 right-4 z-30 w-10 h-10 grid place-items-center rounded-full bg-brand-500 hover:bg-brand-600 text-white shadow-[0_4px_12px_rgba(255,114,0,0.35)] transition"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z" />
          <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
        </svg>
        <ContactsUnreadDot refreshKey={refreshKey} />
      </button>
      <ContactsDrawer
        open={open}
        onClose={handleClose}
      />
    </>
  );
}
