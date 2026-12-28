/**
 * CreatorGigContainer — real-data creator gig footer.
 *
 * Owner directive 2026-12-28: the creator footer must display
 *   avatar · name · ★ rating · 2-line description · hire price ·
 *   Hire button · upward-arrow that opens the creator's other gigs
 *   and posts using the EXISTING Live Feed layout.
 *
 * Sealed-layout constraint: /creator (the DemoFeedPost demo) is sealed
 * and NOT touched here. This component is for the real /[slug] page
 * footer area, driven by real data. Visual shape mirrors the sealed
 * demo container: dark background, avatar + name header, rating line,
 * short description, price + Hire CTA, upward-arrow link.
 *
 * Data model: fed by the owner's published products filtered to
 * `productKind === 'creator_service'`. If the owner has none, the
 * component renders nothing — no gig container is shown for pure-shop
 * owners, matching "gig container" being a creator-only surface.
 *
 * Upward-arrow target: links to `/[slug]/live` which already renders a
 * per-creator feed via the existing FeedViewer layout. No new viewer
 * component is introduced (the simpler-of-the-two options from the
 * phase brief).
 */
import Link from "next/link";
import type { NexUser, Product } from "@/lib/types";

interface Props {
  owner: NexUser;
  /** Owner's catalogue. The container filters to creator_service kind. */
  products: Product[];
  /** Pre-computed rating; the store lacks a rating aggregate today so
   *  callers that haven't wired a real average should pass `null`. The
   *  UI falls back to "New" rather than inventing a star count. */
  rating?: { average: number; count: number } | null;
}

function fmtPrice(minor: number, currency: string): string {
  // Keep display rule minimal — the authoritative number is what the
  // creator typed. Localisation is deliberately out of scope.
  return `${currency.toUpperCase()} ${(minor / 100).toFixed(2)}`;
}

function clampTwoLines(text: string): string {
  // Soft cap at ~120 chars so the "two-line description" footprint is
  // honoured even without CSS line-clamp support in the SSR snapshot.
  if (text.length <= 120) return text;
  return text.slice(0, 117).trimEnd() + "…";
}

export function CreatorGigContainer({ owner, products, rating }: Props) {
  const services = products.filter(
    (p) => p.productKind === "creator_service" && !p.softDeletedAt,
  );
  if (services.length === 0) return null;

  // The container always shows the cheapest live service as the
  // "hire from" price — matches the sealed demo footer behaviour.
  const sorted = [...services].sort(
    (a, b) => (a.priceMinor ?? 0) - (b.priceMinor ?? 0),
  );
  // services.length !== 0 was guarded above, so sorted[0] is defined —
  // but the compiler can't prove it without a non-null assertion.
  const flagship = sorted[0]!;
  const description = flagship.description ?? owner.about ?? "";

  const ratingLabel = rating && rating.count > 0
    ? `★ ${rating.average.toFixed(1)} (${rating.count})`
    : "★ New";

  const feedHref = `/${encodeURIComponent(owner.slug ?? owner.id)}/live`;
  const hireHref = `/hire/${encodeURIComponent(flagship.id)}`;

  return (
    <section
      data-testid="creator-gig-container"
      aria-label={`${owner.displayName} — gig container`}
      className="w-full rounded-2xl bg-black/85 text-white shadow-lg ring-1 ring-white/10 p-4"
    >
      <div className="flex items-start gap-3">
        {owner.profileImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={owner.profileImage}
            alt={`${owner.displayName}'s avatar`}
            className="h-12 w-12 rounded-full object-cover"
            data-testid="creator-gig-avatar"
          />
        ) : (
          <div
            className="h-12 w-12 rounded-full bg-white/10 text-sm grid place-items-center"
            aria-hidden="true"
            data-testid="creator-gig-avatar"
          >
            {owner.displayName.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h2
              data-testid="creator-gig-name"
              className="truncate text-base font-semibold"
            >
              {owner.displayName}
            </h2>
            <Link
              href={feedHref}
              aria-label={`Open ${owner.displayName}'s other gigs and posts`}
              data-testid="creator-gig-expand"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              {/* Upward arrow — unicode, no SVG dep. */}
              <span aria-hidden="true">↑</span>
            </Link>
          </div>
          <div
            data-testid="creator-gig-rating"
            className="mt-0.5 text-xs text-white/80"
          >
            {ratingLabel}
          </div>
          <p
            data-testid="creator-gig-description"
            className="mt-2 text-sm text-white/85"
            style={{
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {clampTwoLines(description || "Available for new projects.")}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <div className="text-sm">
          <span className="text-white/60">from </span>
          <span
            data-testid="creator-gig-price"
            className="font-mono font-semibold text-white"
          >
            {fmtPrice(flagship.priceMinor, flagship.currency ?? "USD")}
          </span>
        </div>
        <Link
          href={hireHref}
          data-testid="creator-gig-hire"
          className="rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-black hover:bg-white/90"
        >
          Hire
        </Link>
      </div>
    </section>
  );
}
