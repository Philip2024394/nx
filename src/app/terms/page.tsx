/**
 * NEX — Terms of Service
 *
 * Standalone page shell. Content body lives in the shared component
 * `src/components/legal/TermsContent.tsx` so the exact same text is
 * rendered inside the in-container MenuPage destination (owner directive
 * 2026-12-19 refinement: menu destinations must not escape the NEX
 * container). Deep-linked /terms continues to work unchanged for
 * bookmarks, search engines and users arriving from outside the app.
 */
import PhoneFrame from '@/components/PhoneFrame';
import TermsContent from '@/components/legal/TermsContent';

export const metadata = {
  title: 'Terms of Service — NEX',
  description: 'Terms governing use of the NEX platform.',
};

export const dynamic = 'force-static';

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.
export default function TermsPage() {
  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Terms of Service — mobile preview">
        <div className="px-5 py-10">
          <TermsContent />
        </div>
      </PhoneFrame>
    </main>
  );
}
