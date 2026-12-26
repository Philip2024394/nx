/**
 * /creator — NEX Creator Services destination (owner-authorised layout
 * late 2026-12-26).
 *
 * Full-screen, TikTok-style vertical scroll-snap feed:
 *   · Each post fills the viewport (video full height + width).
 *   · Creator identity overlays the top of the video (earpiece-safe).
 *   · The gig container (★ rating · Available · Hire price · Hire
 *     button · More from this creator) sits as a tinted-black overlay
 *     at the bottom of the SAME post.
 *   · Swipe up/down snaps to the next creator.
 *
 * Implementation reuse: this route reuses `DemoFeedPost` (full-bleed
 * variant) + `CreatorFooterCard` (tinted-black variant) over
 * `DEMO_CREATOR_SERVICES`. Those components are the only Creator
 * Services implementation in the codebase today.
 *
 * Honesty: no real creators have onboarded yet. The catalogue is
 * labelled example data; the Hire button starts the demo handoff but
 * the operational Supabase transaction journey is a separate task.
 *
 * Isolation: nothing on this page writes to Supabase or the real
 * store. No commission is taken — Creator Hire is a direct agreement
 * between customer and creator (0% NEX commission).
 */
import type { Metadata } from 'next';
import { DemoFeedPost } from '@/components/demo/DemoFeedPost';
import { DEMO_CREATOR_SERVICES } from '@/lib/demo/creator-services';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Creator · NEX',
  description:
    'NEX Creator Services — scroll the creator feed, compare packages, hire directly.',
};

export default function CreatorDestinationPage() {
  return (
    <main className="fixed inset-0 bg-black text-white">
      {/* Back button now lives at the top of the right-side trust rail
          inside each DemoFeedPost (owner directive 2026-12-26). The
          page itself no longer carries a floating back control. */}

      {/* Snap-scroll feed — one post per viewport. */}
      <div
        className="h-[100dvh] w-full snap-y snap-mandatory overflow-y-scroll overscroll-y-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        aria-roledescription="carousel"
        aria-label="NEX Creator feed"
      >
        {DEMO_CREATOR_SERVICES.map((service) => (
          <DemoFeedPost key={service.product.id} service={service} />
        ))}
      </div>
    </main>
  );
}
