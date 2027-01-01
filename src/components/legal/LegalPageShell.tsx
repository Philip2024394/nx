/**
 * LegalPageShell — shared chrome for every Help / Legal destination
 * reachable from the Settings hub (/me).
 *
 * The AccountClient Help-and-Information section lives on the dark
 * wallpaper identity theme used by /me and /claim. Owner directive
 * 2026-12-30: when a user taps one of the Help / Legal rows, the
 * destination must keep the same NEX look — glossy wallpaper + sticky
 * identity header + orange-rimmed cream card holding the content —
 * not a plain white prose page. This shell is the single place that
 * provides that chrome so every target page gets identical treatment.
 *
 * Usage:
 *   <LegalPageShell title="Terms of service" subtitle="Our full terms">
 *     <TermsContent />
 *   </LegalPageShell>
 *
 * Why a server component:
 *   - Needs the visitor identity + location to feed PageShell's
 *     identity header (keeps the hamburger + wallpaper chrome
 *     identical to /me).
 *   - Pages that were previously `force-static` become dynamic because
 *     they now read a cookie; that is intentional and matches /me /
 *     /claim semantics.
 */
import type { ReactNode } from 'react';
import PageShell from '@/components/PageShell';
import { getOrCreateVisitor } from '@/lib/session/session';

interface Props {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Optional data-testid for the outer article card. */
  'data-testid'?: string;
}

export default async function LegalPageShell({
  title,
  subtitle,
  children,
  ...rest
}: Props) {
  const me = await getOrCreateVisitor();

  const stateLabel = me.state === 'claimed'
    ? 'Claimed'
    : me.state === 'guest'
      ? 'NEX Guest'
      : 'Deleted';

  const location = me.location && me.location.enabled
    ? [me.location.city, me.location.region].filter(Boolean).join(', ') || null
    : null;

  const testid = rest['data-testid'] ?? 'legal-page-shell';

  return (
    <PageShell
      title={title}
      subtitle={subtitle}
      identity={{
        profileImage: me.profileImage,
        displayName: me.displayName,
        stateLabel,
        location,
      }}
      wallpaperSrc="/nex-wallpaper-phone.png?v=2"
    >
      {/*
        Orange-rimmed cream content card — matches the SectionCard
        vocabulary used on /me so the surface feels native when the
        user arrives here from the Settings hub. prose-sm keeps the
        body legible without redefining typography per page.
      */}
      <article
        data-testid={testid}
        className={
          'rounded-2xl border-2 border-brand-500/80 bg-stone-50 p-5 ' +
          'shadow-[0_2px_10px_rgba(255,114,0,0.18)] ' +
          'prose prose-sm prose-ink max-w-none'
        }
      >
        {children}
      </article>
    </PageShell>
  );
}
