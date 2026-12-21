import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import { getSignedInSession } from '@/lib/session/signed-in';
import PhoneFrame from '@/components/PhoneFrame';
import NexWelcome from '@/components/landing/NexWelcome';

/**
 * /welcome — NEX guest first-entry surface.
 *
 * Owner directive 2026-12-21: "A guest entering NEX must meet NEX
 * first, not Alex." Previously the MobileSplash "Continue as Guest"
 * button routed straight to `/alex`, which parked the visitor inside
 * someone else's populated profile without framing. This route
 * replaces that landing — it establishes the NEX identity first and
 * offers four genuine navigation actions (Chat / Shops / Discover /
 * Create). See the module header in `components/landing/NexWelcome`
 * for the §1–§4 conditions this surface must satisfy.
 *
 * Behaviour:
 *   • Server component — mints the guest cookie on first touch via
 *     `getOrCreateVisitor()` so the four outbound tile links work
 *     without a secondary redirect (same policy as `app/page.tsx`
 *     and `app/[slug]/page.tsx`).
 *   • Signed-in users should never see this screen — they're
 *     redirected into their own NEX (or /alex fallback) by the
 *     landing page. We re-check `getSignedInSession()` here as a
 *     defence-in-depth measure in case the visitor hits /welcome
 *     directly (bookmark, share link) after signing in.
 *   • Rendered inside the shared `PhoneFrame` chassis so the desktop
 *     presentation matches the established iPhone-frame standard
 *     (owner-sealed presentation rule). On mobile PhoneFrame drops
 *     the bezel — the visitor is already inside a phone.
 */
export const dynamic = 'force-dynamic';

export default async function WelcomePage() {
  const session = await getSignedInSession();
  if (session) {
    const target = session.slug ? `/${session.slug}` : '/alex';
    redirect(target);
  }

  // Mint / refresh the guest cookie so the subsequent navigation
  // (to /alex?sample=1, /offers, /#how, /claim) all run against a
  // consistent visitor identity.
  await getOrCreateVisitor();

  return (
    <PhoneFrame ariaLabel="Welcome to NEX">
      <NexWelcome />
    </PhoneFrame>
  );
}
