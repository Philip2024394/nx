/**
 * /me — the Settings landing page.
 *
 * Owner directive 2026-12-31: Settings is redesigned to match the
 * "NEX Neon City Settings" reference — orange N tile + wordmark
 * header, dark glossy profile card, flat list of 8 preference rows
 * (Account / Notifications / Chat / Media / Appearance / Privacy /
 * Security / Help), full-width Log Out button, and bottom tab bar.
 *
 * The new SettingsClient paints its own cinematic waterfront wallpaper
 * + dark scrim + brand chrome, so this page no longer wraps it in
 * PageShell. PageShell is retained elsewhere for pages whose chrome
 * has not been refreshed yet.
 */
import { getOrCreateVisitor } from '@/lib/session/session';
import SettingsClient from '@/components/SettingsClient';

export const dynamic = 'force-dynamic';

export default async function MePage() {
  const me = await getOrCreateVisitor();
  return <SettingsClient user={me} />;
}
