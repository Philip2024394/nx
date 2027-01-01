/**
 * NEX — Privacy Policy
 *
 * Standalone page shell. Content body lives in the shared component
 * `src/components/legal/PrivacyContent.tsx` so the exact same text is
 * rendered inside the in-container MenuPage destination (owner directive
 * 2026-12-19 refinement: menu destinations must not escape the NEX
 * container). Deep-linked /privacy continues to work unchanged for
 * bookmarks, search engines and users arriving from outside the app.
 *
 * Chrome owner directive 2026-12-30: route through LegalPageShell so
 * the surface wears the same identity header + wallpaper the Settings
 * hub uses.
 */
import LegalPageShell from '@/components/legal/LegalPageShell';
import PrivacyContent from '@/components/legal/PrivacyContent';

export const metadata = {
  title: 'Privacy Policy — NEX',
  description: 'How NEX collects, uses and protects personal information.',
};

export const dynamic = 'force-dynamic';

export default function PrivacyPage() {
  return (
    <LegalPageShell
      title="Privacy policy"
      subtitle="How we protect your data."
      data-testid="privacy-page"
    >
      <PrivacyContent />
    </LegalPageShell>
  );
}
