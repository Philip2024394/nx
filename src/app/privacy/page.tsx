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
import PrivacyContent from '@/components/legal/PrivacyContent';

export const metadata = {
  title: 'Privacy Policy — NEX',
  description: 'How NEX collects, uses and protects personal information.',
};

export const dynamic = 'force-static';

export default function PrivacyPage() {
  return (
    <main className="min-h-screen max-w-2xl mx-auto bg-white/70 backdrop-blur-sm px-5 py-10">
      <PrivacyContent />
    </main>
  );
}
