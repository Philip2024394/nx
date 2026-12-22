/**
 * Destination URL + behaviour builders for the NEX Share panel.
 *
 * Each destination exposes a function that returns either:
 *   • a concrete URL to `window.open(..., '_blank')`, OR
 *   • `{ mode: 'copy' }` when the platform has no reliable web-share
 *     intent and the UX must fall through to Copy Link + a short
 *     instruction, OR
 *   • `{ mode: 'native' }` when the destination defers to the device's
 *     Web Share API (navigator.share).
 *
 * The directive's rule (§2) is respected explicitly:
 *   "Do not claim that NEX can publish directly to a social account
 *    unless that functionality is genuinely supported."
 *
 * The web share intents in this file are the public, documented endpoints
 * that every browser can open without requiring account authorisation:
 *
 *   WhatsApp  : https://api.whatsapp.com/send?text=...
 *   Facebook  : https://www.facebook.com/sharer/sharer.php?u=...
 *
 * Instagram and TikTok do not expose a reliable public web-share intent
 * for arbitrary URLs — attempting to construct one would be dishonest. We
 * return `{ mode: 'copy' }` and let the UI render a short instruction so
 * the visitor pastes the link into the platform's own app. The share
 * panel surfaces this behaviour explicitly ("Copy link & open ...").
 */

export type DestinationPlan =
  | { mode: 'open'; href: string; windowFeatures?: string }
  | { mode: 'copy'; instruction: string }
  | { mode: 'native' };

/** The free-form message that accompanies the URL on text-capable destinations. */
export interface ShareIntent {
  url: string;
  text: string;
  title: string;
}

export function whatsAppPlan(intent: ShareIntent): DestinationPlan {
  // api.whatsapp.com/send is the documented universal share endpoint —
  // works on both wa.me redirect and whatsapp:// deep link devices.
  // Passing the full `text` field (URL inlined) lets WhatsApp render
  // its own preview card for the URL.
  const href = `https://api.whatsapp.com/send?text=${encodeURIComponent(intent.text)}`;
  return { mode: 'open', href };
}

export function facebookPlan(intent: ShareIntent): DestinationPlan {
  // Facebook's sharer composes its own preview from the target URL's
  // OpenGraph tags — we only pass `u` (the URL). Attempting to prefill a
  // `quote` is not reliable across the Facebook stack. We omit explicit
  // windowFeatures: on mobile the browser handles sizing better, and
  // some popup blockers special-case window.open with feature strings.
  const href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(intent.url)}`;
  return { mode: 'open', href };
}

export function instagramPlan(_intent: ShareIntent): DestinationPlan {
  // Instagram has no public share-URL intent for arbitrary links. Honest
  // behaviour: copy the link, surface a short instruction, let the
  // visitor paste into their Instagram story / bio / DM.
  return {
    mode: 'copy',
    instruction: 'Copied. Paste into your Instagram story, bio or DM.',
  };
}

export function tiktokPlan(_intent: ShareIntent): DestinationPlan {
  // Same honest posture as Instagram. TikTok lets users put a link in
  // their bio or caption (where supported by the app) — NEX does not
  // publish on their behalf.
  return {
    mode: 'copy',
    instruction: 'Copied. Paste into your TikTok bio or caption.',
  };
}

export function emailPlan(intent: ShareIntent): DestinationPlan {
  // Email is not in the owner's required list but we expose it via the
  // native share sheet. mailto handoff kept as a defensive fallback for
  // devices without Web Share.
  const href = `mailto:?subject=${encodeURIComponent(intent.title)}&body=${encodeURIComponent(intent.text)}`;
  return { mode: 'open', href };
}

/** Returns true if the current environment exposes `navigator.share`. */
export function canUseNativeShare(): boolean {
  if (typeof navigator === 'undefined') return false;
  return typeof navigator.share === 'function';
}
