/**
 * SampleProfileRibbon — small labelled strip that overlays a
 * populated NEX destination (currently Alex, Clare) when the visitor
 * arrived via the guest-welcome surface rather than a direct share
 * link.
 *
 * Owner directive 2026-12-21:
 *   §4  "Alex remains a demonstration, not the welcome identity.
 *        Label it clearly as a sample NEX profile. Never make Alex
 *        appear to be NEX itself. Never imply that the guest is
 *        Alex or that Alex's identity belongs to them."
 *
 * Shown when the destination page detects `?sample=1` in the URL
 * — the welcome tiles route via /alex?sample=1 to carry that
 * context. Direct share links to /alex (from outside the app) do
 * NOT carry the flag, so a shared Alex link still reads as Alex's
 * real NEX — only the guest-demo entry gets the ribbon.
 *
 * Positioning: absolute, pinned to the top of the destination
 * surface above the existing header chrome. `z-40` keeps it under
 * modals (which use z-50+) but above every tab content pane. On
 * desktop the ribbon sits inside the iPhone chassis because the
 * ribbon renders as a child of the PhoneFrame's body, inheriting
 * its overflow clipping.
 *
 * Accessibility: the ribbon carries `role="note"` + an explicit
 * aria-label so a screen reader announces the sample framing
 * before the destination's own heading (which would otherwise
 * read as "Alex's NEX" with no framing). The "Create your NEX"
 * link is a real navigation to /claim — not a placeholder.
 */
import Link from 'next/link';

export default function SampleProfileRibbon() {
  return (
    <div
      role="note"
      aria-label="This is a sample NEX profile — not your account"
      className="absolute top-0 inset-x-0 z-40 flex items-center justify-between gap-2 bg-ink-900/90 text-white text-[11px] px-3 py-1.5 backdrop-blur-sm"
      data-sample-ribbon="true"
    >
      <span className="leading-snug">
        <span className="font-semibold">Sample NEX profile</span>
        <span className="text-white/70"> — this is what a NEX looks like.</span>
      </span>
      <Link
        href="/claim"
        className="shrink-0 rounded-full bg-brand-500 hover:bg-brand-600 text-white font-semibold px-2.5 py-1 leading-none"
      >
        Create yours
      </Link>
    </div>
  );
}
