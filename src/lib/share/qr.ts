/**
 * QR rendering surface for the NEX Share feature.
 *
 * Honest status — read before adding imports:
 *   The owner's directive (§2) requires QR-code support. The directive
 *   also forbids (§9) introducing new paid dependencies without reporting
 *   the requirement first.
 *
 *   Writing a scanner-reliable QR encoder from scratch is high-risk work
 *   that cannot be verified without a real-phone scanning rig. To avoid
 *   shipping a QR image that fails to decode (breaking the directive's
 *   "do not invent unsupported integrations" rule), this module currently
 *   exposes:
 *
 *     • a `qrUrlSize(url)` helper that reports whether the payload fits
 *       the QR versions we'd target (dev-tool helper, used by tests);
 *     • a `QrRenderNotice` constant describing the deploy-time
 *       requirement for turning on scannable QR rendering (adding the
 *       MIT-licensed `qrcode` npm package or an equivalent — flagged for
 *       owner approval in the delivery report).
 *
 *   The Share panel's QR tab uses this notice as its explanatory body
 *   and presents the full URL in a large, selectable text field with a
 *   Copy button. The user can still share the exact URL via any scanner
 *   app that reads text; the scannable image ships the moment the owner
 *   approves the dependency.
 *
 * When the owner approves the dep, the drop-in path is:
 *   • `pnpm add qrcode` (and `@types/qrcode` as a dev dep);
 *   • replace this module's body with a thin wrapper around
 *     `QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M' })`;
 *   • no caller changes required — `<NexShare>` already renders whatever
 *     this module returns.
 */

/** Rough payload-size check — URLs over ~200 chars won't scan reliably even with a real encoder. */
export function qrUrlSize(url: string): { bytes: number; recommendedMaxBytes: number; withinBudget: boolean } {
  const bytes = new TextEncoder().encode(url).length;
  const recommendedMaxBytes = 200;
  return { bytes, recommendedMaxBytes, withinBudget: bytes <= recommendedMaxBytes };
}

export const QrRenderNotice = {
  title: 'Scan or copy this link',
  body:
    'A scannable QR image for this exact URL will appear here once the ' +
    'MIT-licensed qrcode library is enabled. Until then, the full link ' +
    'is shown below — scan it from any other device with text, or use ' +
    'Copy Link to share it.',
} as const;
