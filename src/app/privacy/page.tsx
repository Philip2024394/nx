/**
 * NEX — Privacy Policy
 *
 * Standalone page shell. Content body lives in the shared component
 * `src/components/legal/PrivacyContent.tsx` so the exact same text is
 * rendered inside the in-container MenuPage destination (owner directive
 * 2026-12-19 refinement: menu destinations must not escape the NEX
 * container). Deep-linked /privacy continues to work unchanged for
 * bookmarks, search engines and users arriving from outside the app.
 */
import PhoneFrame from '@/components/PhoneFrame';
import PrivacyContent from '@/components/legal/PrivacyContent';

export const metadata = {
  title: 'Privacy Policy — NEX',
  description: 'How NEX collects, uses and protects personal information.',
};

export const dynamic = 'force-static';

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.
export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Privacy Policy — mobile preview">
        <div className="px-5 py-10">
          <PrivacyContent />
        </div>
      </PhoneFrame>
    </main>
  );
}
