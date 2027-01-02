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
import NearbyOffersDropdown from '@/components/promo/NearbyOffersDropdown';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Creator · NEX',
  description:
    'NEX Creator Services — scroll the creator feed, compare packages, hire directly.',
};

export default function CreatorDestinationPage() {
  return (
    // Layout policy (owner directive): on desktop the feed renders
    // inside the standard iPhone chassis via <PhoneFrame/>, with the
    // snap-scroll feed scrolling inside the frame (each post sized to
    // the frame's inner 760px). On mobile the chassis is dropped and
    // the page remains a fixed-inset full-viewport overlay — a phone
    // visitor already IS inside a phone.
    <main className="bg-black text-white sm:bg-transparent sm:h-full">
      {/* Back button now lives at the top of the right-side trust rail
          inside each DemoFeedPost (owner directive 2026-12-26). The
          page itself no longer carries a floating back control. */}

      {/* Mobile: fixed full-screen overlay. Desktop: flows into the
          chassis PhoneFrame panel (locked 9:19.5 aspect, ~910px tall at
          420px wide — per `ChassisLayout`). Container height tracks the
          panel via `sm:h-full` so the snap feed never leaves a dead
          band at the bottom of the phone. */}
      <div className="fixed inset-0 bg-black sm:static sm:bg-transparent sm:h-full">
        {/* Page-level header with Nearby Offers dropdown — owner-
            authorised 2027-01-02. Independent of the demo creator
            feed (owner decision D: "Creator dropdown independent
            of demo creator feed, real offers + real business
            conversation only"). The demo creators below are
            not affected and are NEVER the target of an offer
            enquiry — the dropdown's OfferDetail flow targets the
            real business behind each PromoListEntry.shopUserId. */}
        <header className="absolute top-0 left-0 right-0 z-20 bg-gradient-to-b from-black/60 to-transparent pointer-events-none">
          <div className="pointer-events-auto">
            <NearbyOffersDropdown defaultCountry={null} />
          </div>
        </header>
        {/* Snap-scroll feed — one post per frame on desktop, one
            post per viewport on mobile. `--feed-post-h` sizes each
            DemoFeedPost to match this container's own height so the
            snap targets line up with the visible area. */}
        <div
          className="h-[100dvh] sm:h-full w-full snap-y snap-mandatory overflow-y-scroll overscroll-y-contain [--feed-post-h:100dvh] sm:[--feed-post-h:100%] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          aria-roledescription="carousel"
          aria-label="NEX Creator feed"
        >
          {DEMO_CREATOR_SERVICES.map((service) => (
            <DemoFeedPost key={service.product.id} service={service} />
          ))}
        </div>
      </div>
    </main>
  );
}
