/**
 * Home-screen shortcut invite — client-side state + platform detection.
 *
 * Honest about what the web can and cannot do:
 *   - There is no cross-platform API that programmatically adds a
 *     per-URL icon to the user's home screen.
 *   - `beforeinstallprompt` installs the full PWA at start_url, not a
 *     per-contact URL, so we never invoke it from the invite modal.
 *   - The only working per-contact path is: user navigates to the
 *     contact's URL and uses their browser's menu to Add to Home
 *     Screen. When they do, the browser uses whatever manifest is
 *     linked from that page — which we serve per-contact so the icon
 *     carries the contact's name + avatar.
 *
 * As a consequence we track two things SEPARATELY:
 *   - `invited`  — we have shown the invitation (dismissed)
 *   - `added`    — the user told us they added it (self-reported, since
 *                  the web gives us no observable install event)
 *
 * A contact's state is keyed by userId. Guests (ephemeral) use the
 * same key — their state will survive only as long as the browser
 * does.
 */

const PREFIX = 'nex:hs-invite:';
/** Don't re-invite more often than once per 14 days per contact. */
const COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;

export type InviteState = 'none' | 'dismissed' | 'added';

export interface InviteRecord {
  state: InviteState;
  updatedAt: number;
}

function key(userId: string) {
  return `${PREFIX}${userId}`;
}

export function readInvite(userId: string): InviteRecord {
  if (typeof window === 'undefined') return { state: 'none', updatedAt: 0 };
  try {
    const raw = localStorage.getItem(key(userId));
    if (!raw) return { state: 'none', updatedAt: 0 };
    const parsed = JSON.parse(raw) as Partial<InviteRecord>;
    if (parsed && (parsed.state === 'dismissed' || parsed.state === 'added')) {
      return { state: parsed.state, updatedAt: Number(parsed.updatedAt) || 0 };
    }
  } catch { /* corrupt entry → treat as 'none' */ }
  return { state: 'none', updatedAt: 0 };
}

export function writeInvite(userId: string, state: Exclude<InviteState, 'none'>): void {
  if (typeof window === 'undefined') return;
  try {
    const record: InviteRecord = { state, updatedAt: Date.now() };
    localStorage.setItem(key(userId), JSON.stringify(record));
  } catch { /* storage disabled → OK, we just won't suppress */ }
}

/**
 * Whether the invitation modal should be shown for this contact.
 *
 * Suppressed when:
 *   - They already said they added it ('added').
 *   - They dismissed within the cooldown window.
 *   - We're already running inside an installed PWA (there's nothing
 *     meaningful to add — the user is already inside NEX from their
 *     home screen).
 */
export function shouldInvite(userId: string, now: number = Date.now()): boolean {
  if (typeof window === 'undefined') return false;
  if (isStandalone()) return false;
  const rec = readInvite(userId);
  if (rec.state === 'added') return false;
  if (rec.state === 'dismissed' && now - rec.updatedAt < COOLDOWN_MS) return false;
  return true;
}

/**
 * Detect the user's platform well enough to show the right short guide.
 * Deliberately conservative — anything we can't recognise falls through
 * to the "generic" path.
 */
export type Platform = 'ios' | 'android' | 'desktop' | 'other';

export function detectPlatform(): Platform {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent || '';
  // iPadOS 13+ masquerades as Mac with touch. Catch both.
  const iOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && 'ontouchend' in document);
  if (iOS) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  // Rough desktop check — not mobile, not iOS.
  const mobile = /Mobi|Mobile|Tablet/i.test(ua);
  return mobile ? 'other' : 'desktop';
}

/** True when the app is already running as an installed PWA. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  // iOS reports standalone via a non-standard flag.
  const navAny = navigator as unknown as { standalone?: boolean };
  return navAny.standalone === true;
}
