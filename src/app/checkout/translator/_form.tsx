'use client';
/**
 * Client half of /checkout/translator. Kept separate so the parent
 * page can stay a Server Component and we only ship the button
 * interaction to the browser.
 */
import { useState } from 'react';

export default function TranslatorCheckoutForm({ returnTo }: { returnTo: string }) {
  const [busy, setBusy] = useState(false);

  function activate() {
    setBusy(true);
    // Brief visual delay so the UI reads as a checkout interaction,
    // not an instant toggle. We never POST anywhere — this is a stub.
    setTimeout(() => {
      const sep = returnTo.includes('?') ? '&' : '?';
      window.location.href = `${returnTo}${sep}translator=on`;
    }, 650);
  }

  return (
    <button
      type="button"
      onClick={activate}
      disabled={busy}
      className="w-full rounded-xl bg-brand-500 text-white py-3 font-semibold hover:bg-brand-600 shadow-[0_4px_12px_rgba(255,114,0,0.35)] disabled:opacity-60"
    >
      {busy ? 'Activating…' : 'Activate translator'}
    </button>
  );
}
