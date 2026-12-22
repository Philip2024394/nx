/**
 * ReviewCarousel — a left-scrolling marquee of reviews for one Door
 * Knocker tier.
 *
 * Rendered inside each tier `<article>` on /door-knocker, directly
 * below the "Pay with Stripe" + "Configure this package" CTAs.
 *
 * Honesty rules (owner-authorised 2026-12-19):
 *   - Seed reviews carry `status: 'seeded'`. The card for a seed review
 *     is tagged with a visible "Illustrative example" pill so a
 *     visitor never confuses a plausible seed with a genuine purchase
 *     review.
 *   - Live user-submitted reviews (`status: 'approved'`) render WITHOUT
 *     the illustrative tag. `pending` and `rejected` are filtered out
 *     upstream by `listReviewsForPackage`.
 *   - Shop reviewers (`authorKind: 'shop'`) render with a small
 *     storefront glyph; persons get an initials chip. Both carry the
 *     reviewer's country flag.
 *
 * Motion:
 *   - Pure-CSS marquee: the track is duplicated inline, then animated
 *     with `transform: translateX(-50%)` so the loop is seamless.
 *   - `prefers-reduced-motion: reduce` halts the animation — the
 *     cards remain visible, just stationary.
 *   - Hover pauses the animation so a visitor can read a specific
 *     card. Implemented with `group-hover:[animation-play-state:paused]`.
 *
 * This is a server component. It only reads data and emits JSX.
 */
import Link from 'next/link';
import {
  formatReviewDate,
  listReviewsForPackage,
  type Review,
} from '@/lib/door-knocker/reviews';
import ReviewAvatar from '@/components/door-knocker/ReviewAvatar';

type PackageId = 'starter' | 'professional' | 'elite';

export default function ReviewCarousel({ packageId }: { packageId: PackageId }) {
  const reviews = listReviewsForPackage(packageId);

  if (reviews.length === 0) {
    return null;
  }

  // Duplicate the deck so the -50% translate loops cleanly.
  const loop: readonly Review[] = [...reviews, ...reviews];

  // Pace: 6 seconds per card feels readable on desktop; scale by the
  // real review count, not the duplicated loop, so the perceived speed
  // stays consistent whatever the tier size.
  const durationSeconds = Math.max(18, reviews.length * 6);
  const animationName = `dkReviewMarquee_${packageId}`;

  return (
    <div
      className="relative mt-5 -mx-6 sm:-mx-8"
      aria-label={`Reviews for the ${packageId} package`}
    >
      {/* Scoped keyframes. Each tier has its own named animation so
          the three carousels never fight for the same @keyframes
          scope if a future refactor inlines this component. */}
      <style>{`
        @keyframes ${animationName} {
          0%   { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .dk-review-track-${packageId} {
          animation: ${animationName} ${durationSeconds}s linear infinite;
          will-change: transform;
        }
        .dk-review-group-${packageId}:hover .dk-review-track-${packageId} {
          animation-play-state: paused;
        }
        @media (prefers-reduced-motion: reduce) {
          .dk-review-track-${packageId} { animation: none !important; }
        }
      `}</style>

      <div className="flex items-center justify-between px-6 sm:px-8 mb-2">
        <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-500">
          What people are saying
        </h3>
        <Link
          href={`/door-knocker/review?package=${packageId}`}
          className="text-[11px] font-semibold text-ink-50/80 hover:text-white underline underline-offset-4 decoration-white/30 hover:decoration-brand-500"
        >
          Leave a review →
        </Link>
      </div>

      <div
        className={`dk-review-group-${packageId} overflow-hidden`}
        style={{
          // Edge fade so cards appear to slide in/out of a window
          // rather than hard-cut at the article's rounded border.
          maskImage:
            'linear-gradient(to right, transparent 0, #000 48px, #000 calc(100% - 48px), transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to right, transparent 0, #000 48px, #000 calc(100% - 48px), transparent 100%)',
        }}
      >
        <ul
          className={`dk-review-track-${packageId} flex gap-3 w-max px-6 sm:px-8`}
        >
          {loop.map((review, i) => (
            <ReviewCard
              key={`${review.id}-${i}`}
              review={review}
              // Only the first half of the duplicated loop is announced
              // to screen readers; the second half is pure decoration.
              ariaHidden={i >= reviews.length}
            />
          ))}
        </ul>
      </div>
    </div>
  );
}

/** One review card. Tinted to match the dark tier container. */
function ReviewCard({
  review,
  ariaHidden,
}: {
  review: Review;
  ariaHidden: boolean;
}) {
  const isSeed = review.status === 'seeded';
  const isShop = review.authorKind === 'shop';

  return (
    <li
      aria-hidden={ariaHidden ? 'true' : 'false'}
      className="shrink-0 w-[280px] sm:w-[320px] rounded-xl bg-ink-900/70 ring-1 ring-white/10 p-4 text-ink-50/90 shadow-[0_12px_30px_-20px_rgba(0,0,0,0.65)]"
    >
      <header className="flex items-center gap-3">
        <ReviewAvatar
          name={review.authorName}
          countryCode={review.authorCountryCode}
          kind={isShop ? 'shop' : 'person'}
          size={56}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-white truncate">
              {review.authorName}
            </span>
          </div>
          <div className="text-[11px] text-ink-50/60">
            {formatReviewDate(review.createdAt)}
            {isShop ? ' · Shop on NEX' : ''}
          </div>
        </div>
      </header>

      <StarRow rating={review.rating} />

      <p className="mt-2 text-[13px] leading-relaxed text-ink-50/90">
        {review.text}
      </p>

      {isSeed && (
        <div className="mt-3 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/5 ring-1 ring-white/15 text-[10px] uppercase tracking-wider text-ink-50/70 font-bold">
          Illustrative example
        </div>
      )}
    </li>
  );
}

/** Gold star row. Rendered 5 stars; unfilled are dim grey for contrast. */
function StarRow({ rating }: { rating: 1 | 2 | 3 | 4 | 5 }) {
  return (
    <div
      className="mt-2 flex items-center gap-0.5"
      role="img"
      aria-label={`${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= rating;
        return (
          <svg
            key={n}
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill={filled ? '#F5B301' : 'transparent'}
            stroke={filled ? '#F5B301' : 'rgba(255,255,255,0.35)'}
            strokeWidth="1.75"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3l2.78 5.63 6.22.9-4.5 4.39 1.06 6.18L12 17.77 6.44 20.1 7.5 13.92 3 9.53l6.22-.9L12 3z" />
          </svg>
        );
      })}
    </div>
  );
}
