'use client';

/**
 * AskAboutProductButton — entry point from a product tile into chat.
 *
 * Posts a [PRODUCT_CARD]-prefixed message to the existing
 * POST /api/messages endpoint. The server treats it as any other
 * personal_message write (same rate limits, same storage boundary),
 * so no new infrastructure is required. The product card renderer
 * picks up the prefix on the receiving side.
 *
 * Why not a deep-link to the inbox? A deep-link would open a blank
 * compose for the buyer to type into, duplicating the product
 * context they just saw. Posting the card directly gives the seller
 * the full context on arrival and matches the WhatsApp catalogue
 * sharing pattern.
 */

import { useState } from 'react';
import { serializeProductCard, type ProductCardPayload } from './ProductCardMessage';

export default function AskAboutProductButton({
  product,
  shopOwnerUserId,
  defaultText = 'Hi — is this still available?',
  label = 'Ask about this product',
  className,
}: {
  product: ProductCardPayload;
  shopOwnerUserId: string;
  defaultText?: string;
  label?: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function send() {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    const body = serializeProductCard(product, defaultText);
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ownerUserId: shopOwnerUserId, body }),
      });
      let payload: unknown = null;
      try { payload = await res.json(); } catch { /* keep null */ }
      if (!res.ok) {
        const code = (payload && typeof payload === 'object' && 'error' in payload)
          ? String((payload as { error: unknown }).error)
          : 'request_failed';
        setNotice(`Could not send (${code}).`);
      } else {
        setNotice('Sent — the seller will reply from their NEX inbox.');
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={send}
        disabled={busy}
        className="text-xs px-3 py-1.5 rounded-md bg-brand-500 hover:bg-brand-600 disabled:bg-ink-300 text-white"
      >
        {busy ? 'Sending…' : label}
      </button>
      {notice && (
        <div role="status" aria-live="polite" className="mt-1 text-[11px] text-ink-600">
          {notice}
        </div>
      )}
    </div>
  );
}
