/**
 * Sample 2 — Respond to a Find It customer request.
 *
 * Sealed 2027-01-01. Offers the seller TWO honest paths:
 *   1. Catalogue pull — pick a Sample 2 product; listingRef is the
 *      product slug; priceMinor is pulled from the catalogue; badge
 *      reads "catalogue pull".
 *   2. Quotation — listingRef stays null; isQuotation true; seller
 *      enters priceMinor manually; badge reads "Quotation — not linked
 *      to a catalogue product".
 *
 * Doctrine:
 *   • We DO NOT mix the two paths — the seller must choose one. This
 *     prevents a fabricated "catalogue pull" offer whose price doesn't
 *     actually match the catalogue.
 *   • The store enforces the business→match relationship (doctrine
 *     §matcher: sellers can't respond to requests they weren't matched
 *     to). We still disable Send when no match exists for a clean UX.
 */
'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2OwnerHeader } from '@/lib/sample-2/OwnerHeader';
import {
  getFindItRequest,
  listMatchesForRequest,
  listOffersForRequest,
  sendFindItOffer,
  subscribeFindItChanges,
} from '@/lib/find-it/store';
import {
  FIND_IT_KIND_LABELS,
  type FindItOffer,
  type FindItRequest,
} from '@/lib/find-it/types';
import { SAMPLE_2_PRODUCTS, type Sample2Product } from '@/lib/sample-2/catalogue';
import { appendMessage } from '@/lib/sample-2/chatStorage';
import { encodeFindItOfferPayload } from '@/components/chat/findItOfferCard';

const BUSINESS_REF = 'sample-2';

type Mode = 'catalogue' | 'quotation';

export default function Sample2OwnerRespondPage() {
  const params = useParams<{ requestId: string }>();
  const requestId = params?.requestId ?? '';
  const router = useRouter();

  const [request, setRequest] = useState<FindItRequest | null>(null);
  const [offers, setOffers] = useState<FindItOffer[]>([]);
  const [isMatched, setIsMatched] = useState(false);
  const [mode, setMode] = useState<Mode>('catalogue');
  const [pickedSlug, setPickedSlug] = useState<string>(SAMPLE_2_PRODUCTS[0]?.slug ?? '');
  const [quoteTitle, setQuoteTitle] = useState('');
  const [quotePriceMajor, setQuotePriceMajor] = useState('');
  const [note, setNote] = useState('');
  const [leadTime, setLeadTime] = useState('');
  const [deliveryTerms, setDeliveryTerms] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rebuild = useCallback(() => {
    if (!requestId) return;
    setRequest(getFindItRequest(requestId));
    setOffers(listOffersForRequest(requestId).filter((o) => o.businessRef === BUSINESS_REF));
    const matches = listMatchesForRequest(requestId);
    setIsMatched(matches.some((m) => m.businessRef === BUSINESS_REF));
  }, [requestId]);

  useEffect(() => {
    rebuild();
    const unsub = subscribeFindItChanges(rebuild);
    return unsub;
  }, [rebuild]);

  const pickedProduct: Sample2Product | undefined = useMemo(
    () => SAMPLE_2_PRODUCTS.find((p) => p.slug === pickedSlug),
    [pickedSlug],
  );

  function onSend() {
    if (!request) return;
    setError(null);
    if (mode === 'catalogue') {
      if (!pickedProduct) {
        setError('Pick a catalogue product first.');
        return;
      }
    } else {
      if (!quoteTitle.trim()) {
        setError('Add a title for your quotation.');
        return;
      }
      const priceN = Number(quotePriceMajor);
      if (!Number.isFinite(priceN) || priceN < 0) {
        setError('Enter a non-negative price.');
        return;
      }
    }
    setSubmitting(true);
    const priceMinor =
      mode === 'catalogue'
        ? (pickedProduct?.priceMinor ?? null)
        : Math.max(0, Math.round(Number(quotePriceMajor) * 100));
    const result = sendFindItOffer({
      requestId,
      businessRef: BUSINESS_REF,
      listingRef: mode === 'catalogue' ? (pickedProduct?.slug ?? null) : null,
      listingSource: mode === 'catalogue' ? 'sample2_product' : 'quotation',
      title: mode === 'catalogue' ? (pickedProduct?.name ?? 'Offer') : quoteTitle.trim(),
      note: note.trim(),
      priceMinor,
      currency: 'GBP',
      quantityAvailable: null,
      isQuotation: mode === 'quotation',
      leadTime: leadTime.trim() || null,
      deliveryTerms: deliveryTerms.trim() || null,
      attachments: [],
      validUntil: validUntil ? new Date(validUntil).toISOString() : null,
    });
    setSubmitting(false);
    if ('kind' in result) {
      setError(result.message);
      return;
    }
    // Emit a [FIND_IT_OFFER] chat card to the customer so the offer is
    // visible in their chat thread as well as on the find-it detail
    // page. The card is deep-link only — Accept/Decline always happens
    // inside /find-it/<requestId> where the find-it store is the single
    // authority for offer state (doctrine: no split-state between chat
    // and offer record).
    try {
      const offer = result.offer;
      const trailing = note.trim();
      const body = encodeFindItOfferPayload(
        {
          offerId: offer.id,
          requestId,
          businessRef: BUSINESS_REF,
          title: offer.title,
          priceMinor: offer.priceMinor,
          currency: offer.currency,
          isQuotation: offer.isQuotation,
          listingRef: offer.listingRef ?? null,
        },
        trailing,
      );
      appendMessage(request.customerRef, {
        id: `msg_${offer.id}`,
        author: 'seller',
        text: body,
        at: Date.now(),
        clientMessageId: `find-it-offer:${offer.id}`,
      });
    } catch {
      // Chat emission is best-effort — the offer is already persisted in
      // the find-it store; a chat append failure must not block the UX.
    }
    // Clear quote-specific inputs on success; rebuild via subscription.
    setNote('');
    setQuoteTitle('');
    setQuotePriceMajor('');
  }

  if (!requestId) return null;
  if (!request) {
    return (
      <Sample2BackgroundLayer scrim="strong">
        <div className="relative mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center gap-3 px-6 text-center text-white">
          <p className="text-[12px] text-white/70">Request not found on this device.</p>
          <Link
            href="/link-page/sample-2/owner/requests"
            className="rounded-full bg-orange-500 px-4 py-2 text-[12px] font-semibold"
          >
            Back to inbox
          </Link>
        </div>
      </Sample2BackgroundLayer>
    );
  }

  const closed =
    request.status === 'closed' ||
    request.status === 'expired' ||
    request.status === 'cancelled';

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex min-h-screen max-w-sm flex-col gap-3 px-5 pb-10 pt-5">
        <Sample2OwnerHeader
          eyebrow="Find It"
          title={request.title || '(untitled)'}
          showBack
          rightAction="home"
        />

        <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-orange-400/30">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-orange-200">
            Customer is asking
          </div>
          <p className="mt-1 text-[12px] leading-snug text-white/85">
            {FIND_IT_KIND_LABELS[request.detail.kind]}
            {request.description ? ` · ${request.description}` : ''}
          </p>
          <RequestDetailSummary request={request} />
        </section>

        {!isMatched && (
          <div className="rounded-xl bg-rose-500/15 p-3 text-[11px] text-rose-200 ring-1 ring-inset ring-rose-400/40">
            Your business is not a current match for this request — the store
            will refuse to send.
          </div>
        )}
        {closed && (
          <div className="rounded-xl bg-neutral-500/15 p-3 text-[11px] text-neutral-200 ring-1 ring-inset ring-neutral-400/40">
            This request is {request.status} — no more offers accepted.
          </div>
        )}

        {/* Mode switch */}
        <div className="flex gap-2">
          <ModeButton
            active={mode === 'catalogue'}
            onClick={() => setMode('catalogue')}
            label="Catalogue pull"
          />
          <ModeButton
            active={mode === 'quotation'}
            onClick={() => setMode('quotation')}
            label="Quotation"
          />
        </div>

        {mode === 'catalogue' ? (
          <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-white/10">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-white/60">
              Pick a product
            </div>
            <ul className="mt-2 space-y-1.5">
              {SAMPLE_2_PRODUCTS.map((p) => (
                <li key={p.slug}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-neutral-900/70 p-2 ring-1 ring-inset ring-white/5 hover:ring-orange-400/40">
                    <input
                      type="radio"
                      name="sample2-product"
                      checked={pickedSlug === p.slug}
                      onChange={() => setPickedSlug(p.slug)}
                      className="h-4 w-4 accent-orange-500"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-semibold text-white">
                        {p.name}
                      </div>
                      <div className="truncate text-[10.5px] text-white/60">
                        {p.tagline}
                      </div>
                    </div>
                    <div className="shrink-0 text-[12px] font-semibold text-emerald-300">
                      £{(p.priceMinor / 100).toFixed(2)}
                    </div>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-amber-400/30">
            <div className="flex items-center justify-between">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-amber-200">
                Quotation
              </div>
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-inset ring-amber-400/40">
                Not linked to a catalogue product
              </span>
            </div>
            <div className="mt-2 space-y-2">
              <SellerField label="Offer title *">
                <input
                  value={quoteTitle}
                  onChange={(e) => setQuoteTitle(e.target.value)}
                  maxLength={120}
                  className={sellerInputClass}
                  placeholder="e.g. Custom boot batch — 6-week lead"
                />
              </SellerField>
              <SellerField label="Price (£, major) *">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={quotePriceMajor}
                  onChange={(e) => setQuotePriceMajor(e.target.value)}
                  className={sellerInputClass}
                  placeholder="199.00"
                />
              </SellerField>
            </div>
          </section>
        )}

        {/* Shared fields */}
        <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-white/10">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-white/60">
            Offer details
          </div>
          <div className="mt-2 space-y-2">
            <SellerField label="Note to customer">
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                maxLength={600}
                className={sellerInputClass}
                placeholder="Why this fits, options, next steps…"
              />
            </SellerField>
            <div className="grid grid-cols-2 gap-2">
              <SellerField label="Lead time">
                <input
                  value={leadTime}
                  onChange={(e) => setLeadTime(e.target.value)}
                  maxLength={60}
                  className={sellerInputClass}
                  placeholder="3–5 days"
                />
              </SellerField>
              <SellerField label="Valid until">
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className={sellerInputClass}
                />
              </SellerField>
            </div>
            <SellerField label="Delivery terms">
              <input
                value={deliveryTerms}
                onChange={(e) => setDeliveryTerms(e.target.value)}
                maxLength={120}
                className={sellerInputClass}
                placeholder="Royal Mail tracked / collection / etc."
              />
            </SellerField>
          </div>
        </section>

        {error && (
          <div className="rounded-xl bg-rose-500/15 p-3 text-[12px] text-rose-200 ring-1 ring-inset ring-rose-400/40">
            {error}
          </div>
        )}

        <button
          onClick={onSend}
          disabled={submitting || !isMatched || closed}
          className="w-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 px-5 py-3 text-[13px] font-semibold text-white shadow-lg ring-1 ring-orange-300/40 transition hover:brightness-110 disabled:opacity-50"
        >
          {submitting ? 'Sending…' : mode === 'catalogue' ? 'Send catalogue offer' : 'Send quotation'}
        </button>

        {/* Prior offers from us */}
        {offers.length > 0 && (
          <section className="rounded-2xl bg-black/40 p-3 ring-1 ring-inset ring-white/5">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-white/60">
              Your offers on this request ({offers.length})
            </div>
            <ul className="mt-2 space-y-1.5">
              {offers.map((o) => (
                <li key={o.id} className="rounded-xl bg-neutral-900/60 p-2 ring-1 ring-inset ring-white/5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12px] text-white">
                      {o.title}
                    </span>
                    <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-white/60">
                      {o.status}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-white/60">
                    {o.priceMinor != null ? `£${(o.priceMinor / 100).toFixed(2)}` : '—'} ·{' '}
                    {o.isQuotation ? 'quotation' : 'catalogue pull'} · {new Date(o.createdAt).toLocaleString()}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <button
          onClick={() => router.push('/link-page/sample-2/owner/requests')}
          className="mt-2 w-full rounded-full bg-black/40 px-4 py-2 text-[11px] font-semibold text-white/80 ring-1 ring-inset ring-white/10"
        >
          Back to inbox
        </button>
      </div>
    </Sample2BackgroundLayer>
  );
}

const sellerInputClass =
  'w-full rounded-xl bg-neutral-900/80 px-3 py-2 text-[13px] text-white placeholder:text-white/30 ring-1 ring-inset ring-white/10 focus:outline-none focus:ring-orange-400/60';

function SellerField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="mb-1 text-[10.5px] font-semibold text-white/75">{label}</div>
      {children}
    </label>
  );
}

function ModeButton({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 rounded-full px-3 py-2 text-[11.5px] font-semibold ring-1 ring-inset transition ${
        active
          ? 'bg-orange-500/20 text-orange-200 ring-orange-400/60'
          : 'bg-black/40 text-white/70 ring-white/10 hover:text-white'
      }`}
    >
      {label}
    </button>
  );
}

function RequestDetailSummary({ request }: { request: FindItRequest }) {
  const d = request.detail;
  const rows: Array<[string, string | number | undefined]> = [];
  if (d.kind === 'product') {
    rows.push(
      ['Product', d.item],
      ['Qty', d.quantity],
      ['Brand', d.brand],
      ['Size', d.size],
      ['Colour', d.colour],
      ['Budget', d.budgetMinor != null ? `£${(d.budgetMinor / 100).toFixed(2)}` : undefined],
    );
  }
  rows.push(
    ['Country', request.country],
    ['Same-country only', request.visibility.sameCountryOnly ? 'yes' : 'no'],
  );
  return (
    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10.5px] text-white/70">
      {rows
        .filter(([, v]) => v !== undefined && v !== '' && v !== null)
        .map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2 border-b border-white/5 py-0.5">
            <dt className="text-white/50">{k}</dt>
            <dd className="truncate text-white/85">{String(v)}</dd>
          </div>
        ))}
    </dl>
  );
}
