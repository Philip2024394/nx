/**
 * /live/how-it-works — Live-specific explainer.
 *
 * Reached from the "How NEX Live works" row in the NEX Directory.
 * Previously that row routed to `/how-nex-works`, which is the generic
 * guest-conversion explainer AND which redirects signed-in users away
 * from the current surface. Both symptoms made the row feel like a
 * wrong-screen diversion.
 *
 * This route:
 *   • Renders inside the shared PhoneFrame chassis (desktop sees the
 *     iPhone bezel, mobile drops it) so the user never leaves the
 *     mobile-first presentation. Matches the sealed
 *     feedback_nx_mobile_frame_desktop rule for D:\\nx.
 *   • Does NOT redirect signed-in users — Live discovery is public
 *     (Principle #1); the help page should be reachable from inside
 *     Live without booting the viewer out to their own slug page.
 *   • Explains Live specifically: what it is, who can see what, how
 *     to publish, what audience modes mean.
 */
import type { Metadata } from 'next';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'How NEX Live works',
  description: 'What NEX Live is and who can see what.',
};

export default function LiveHowItWorksPage() {
  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <div className="bg-white sm:h-[760px] sm:overflow-y-auto">
          <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
            <Link
              href="/live"
              prefetch={false}
              className="text-sm text-gray-600 hover:text-gray-900"
            >
              ← Live
            </Link>
            <h1 className="text-sm font-semibold text-gray-900">How NEX Live works</h1>
          </header>

          <div className="px-4 py-5 space-y-5 text-ink-900">
            <section>
              <p className="text-[13px] leading-relaxed text-ink-700">
                NEX Live is the public feed inside NEX. Creators post short
                videos, photos and updates; anyone — including guests — can
                browse, like, comment and follow.
              </p>
            </section>

            <section>
              <h2 className="text-xs font-black uppercase tracking-wider text-brand-500 mb-2">
                Who can see what
              </h2>
              <ul className="space-y-2 text-[13px] leading-relaxed">
                <li>
                  <span className="font-semibold">Public posts</span> — visible
                  to everyone, including guests. Discoverable in the For You
                  and Following feeds.
                </li>
                <li>
                  <span className="font-semibold">Selected audience</span> —
                  visible only to the contacts the creator picks. Never shown
                  to the public feed; not reachable by URL enumeration.
                </li>
                <li>
                  <span className="font-semibold">Private posts</span> — visible
                  only to the creator. Useful for drafts and personal archive.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="text-xs font-black uppercase tracking-wider text-brand-500 mb-2">
                Posting
              </h2>
              <p className="text-[13px] leading-relaxed">
                Claimed accounts can publish from the Live feed. Each post
                attaches to the creator's NEX identity — likes, comments and
                follows are tied to real accounts, not anonymous handles.
              </p>
            </section>

            <section>
              <h2 className="text-xs font-black uppercase tracking-wider text-brand-500 mb-2">
                Discovery is open
              </h2>
              <p className="text-[13px] leading-relaxed">
                You do not need an account to browse Live. Guests see the same
                public posts a signed-in viewer sees. Claiming an account only
                unlocks publishing, following, saving and comment history.
              </p>
            </section>

            <section className="pt-2">
              <Link
                href="/live"
                prefetch={false}
                className="block w-full text-center rounded-xl bg-brand-500 text-white font-semibold text-sm py-3 hover:bg-brand-600"
              >
                Open the Live feed
              </Link>
            </section>
          </div>
        </div>
    </main>
  );
}
