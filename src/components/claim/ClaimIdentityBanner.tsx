'use client';

/**
 * Live-updating identity banner for the /claim page content area.
 *
 * Renders the glossy-black "You are currently" card with the visitor's
 * NX-prefixed ID and a caption that mirrors what they've typed so far:
 *
 *   - Nothing typed yet  → "NEX Guest — automatic, no registration"
 *   - Name only          → "<name> — automatic, no registration"
 *   - Country only       → "NEX Guest — <Country>"
 *   - Name + Country     → "<name> — <Country>"
 *
 * The decorative gloss/radial-gradient layer matches the previous
 * server-rendered banner exactly so there is no visual flicker when
 * the page hydrates.
 */
import { COUNTRIES } from '@/lib/countries';
import { useClaimDraft } from './ClaimDraft';

export function ClaimIdentityBanner({ nexId }: { nexId: string | null | undefined }) {
  const draft = useClaimDraft();
  const typedName = draft?.displayName?.trim() ?? '';
  const countryCode = draft?.country ?? '';
  const countryName = countryCode
    ? COUNTRIES.find((c) => c.code === countryCode)?.name ?? null
    : null;

  const namePart = typedName || 'NEX Guest';
  const tailPart = countryName ?? 'automatic, no registration';
  const caption = `${namePart} — ${tailPart}`;

  return (
    <section className="relative overflow-hidden rounded-2xl border-2 border-brand-500 p-4 bg-gradient-to-br from-black via-ink-900 to-black shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_6px_18px_rgba(0,0,0,0.25)]">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(120% 70% at 25% 0%, rgba(255,255,255,0.10), transparent 60%),'
            + 'radial-gradient(90% 60% at 95% 110%, rgba(255,255,255,0.06), transparent 60%)',
        }}
      />
      <div className="relative">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-brand-400">
          You are currently
        </div>
        <div className="mt-1 font-mono text-xl font-bold tracking-wide text-white">
          {nexId ? nexId.replace(/^NG-/, 'NX-') : ''}
        </div>
        <div
          className="mt-1 text-xs text-ink-300"
          aria-live="polite"
          data-testid="claim-banner-caption"
        >
          {caption}
        </div>
      </div>
    </section>
  );
}
