/**
 * NEX — Terms of Service
 *
 * Standalone page shell. Content body lives in the shared component
 * `src/components/legal/TermsContent.tsx` so the exact same text is
 * rendered inside the in-container MenuPage destination (owner directive
 * 2026-12-19 refinement: menu destinations must not escape the NEX
 * container). Deep-linked /terms continues to work unchanged for
 * bookmarks, search engines and users arriving from outside the app.
 *
 * Chrome owner directive 2026-12-30: route through LegalPageShell so
 * the surface wears the same identity header + wallpaper the Settings
 * hub uses. The page becomes dynamic because it now reads the visitor
 * cookie for the identity row.
 */
import LegalPageShell from '@/components/legal/LegalPageShell';
import TermsContent from '@/components/legal/TermsContent';

export const metadata = {
  title: 'Terms of Service — NEX',
  description: 'Terms governing use of the NEX platform.',
};

export const dynamic = 'force-dynamic';

export default function TermsPage() {
  return (
    <LegalPageShell
      title="Terms of service"
      subtitle="Read our terms and conditions."
      data-testid="terms-page"
    >
      <TermsContent />
    </LegalPageShell>
  );
}
