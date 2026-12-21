import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import { getSignedInSession } from '@/lib/session/signed-in';
import PhoneFrame from '@/components/PhoneFrame';
import HowNexWorks from '@/components/landing/HowNexWorks';

/**
 * /how-nex-works — NEX guest conversion explainer.
 *
 * Owner directive 2026-12-21 (follow-up to the NEX-first welcome):
 * extend the /welcome experience with a prominent-but-secondary
 * "How NEX Works" option. This route is the destination of that
 * tile.
 *
 * Behaviour:
 *   • Server component — mints the guest cookie on first touch via
 *     `getOrCreateVisitor()` so the closing CTAs (/claim, /welcome)
 *     work without a secondary redirect (same policy as /welcome
 *     and /[slug]).
 *   • Signed-in users should never see this guest explainer — the
 *     landing page already redirects them into their own NEX; we
 *     re-check `getSignedInSession()` here as defence-in-depth so a
 *     bookmark or shared link doesn't drop a signed-in visitor into
 *     the guest conversion pitch.
 *   • Rendered inside the shared `PhoneFrame` chassis so the desktop
 *     presentation matches the established iPhone-frame standard and
 *     the mobile presentation drops the bezel exactly like /welcome.
 */
export const dynamic = 'force-dynamic';

export default async function HowNexWorksPage() {
  const session = await getSignedInSession();
  if (session) {
    const target = session.slug ? `/${session.slug}` : '/alex';
    redirect(target);
  }

  await getOrCreateVisitor();

  return (
    <PhoneFrame ariaLabel="How NEX Works">
      <HowNexWorks />
    </PhoneFrame>
  );
}
