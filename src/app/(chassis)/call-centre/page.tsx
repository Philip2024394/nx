import { getOrCreateVisitor } from '@/lib/session/session';
import CallCentreHubClient from '@/components/call-centre/CallCentreHubClient';

/**
 * /call-centre — NX Call Centre hub.
 *
 * Owner directive 2026-12-31: NX needs a page-level Call Centre
 * destination (matching the nexapp Call Centre surface), in addition
 * to the in-chat <CallCentre/> panel. Three entry tiles — Voice,
 * Video, Camera — all respecting the mobile-first PhoneFrame chassis
 * and the brand palette. Peer signalling is NOT wired on NX yet, so
 * the sub-pages label themselves honestly (preview-only, placeholder
 * tiles) rather than pretending a call is being placed.
 *
 * Server component — mints the guest cookie on first touch via
 * `getOrCreateVisitor()` so the Hub, Find-Friends, and Inbox links
 * resolve immediately. Everything else runs client-side.
 */
export const dynamic = 'force-dynamic';

export default async function CallCentrePage() {
  const visitor = await getOrCreateVisitor();
  return (
    <CallCentreHubClient
      displayName={visitor.displayName ?? 'NEX visitor'}
      isGuest={visitor.state === 'guest'}
    />
  );
}
