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
import TermsContent from '@/components/legal/TermsContent';

export const metadata = {
  title: 'Terms of Service — NEX',
  description: 'Terms governing use of the NEX platform.',
};

export const dynamic = 'force-static';

export default function TermsPage() {
  return (
    <main className="min-h-screen max-w-2xl mx-auto bg-white/70 backdrop-blur-sm px-5 py-10">
      <TermsContent />
    </main>
  );
}
