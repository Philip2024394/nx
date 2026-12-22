/**
 * BackToSettings — small "← Settings" pill used at the top of each
 * settings-subpage body (Account details, Security & privacy, Status
 * settings, NEX Vault). Owner directive 2026-12-22: Settings is a
 * navigation hub, so every leaf page needs a visible way back to it.
 *
 * Deliberately a dedicated component, not another PageShell prop, so
 * other hub consumers (e.g. an inline sub-page inside an overlay) can
 * reuse the same "back to settings" affordance without touching the
 * shared shell.
 */
import Link from 'next/link';

export default function BackToSettings() {
  return (
    <Link
      href="/me"
      data-testid="back-to-settings"
      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-500 hover:text-brand-600 mb-3"
    >
      <span aria-hidden>←</span>
      <span>Settings</span>
    </Link>
  );
}
