/**
 * (chassis) — persistent iPhone-frame layout for internal NX screens.
 *
 * Owner directive 2026-12-29 (Option A, approved): one PhoneFrame, owned
 * by this shared Next.js layout, rendered ONCE and kept mounted across
 * every internal mobile-app screen. Previously each page imported
 * PhoneFrame independently, so navigation tore down and remounted the
 * chassis — visible as "jumping to another desktop screen" on 1440×900.
 *
 * Scope — what lives in this group:
 *   • Every internal mobile-app screen (Welcome, Live, Creator, [slug],
 *     packages, billing, checkout, claim, inbox, chat, me/* settings,
 *     link-page editor target, shop management, etc).
 *
 * Scope — what stays OUTSIDE:
 *   • Public landing `/` and `/door-knocker` (have their own full-width
 *     presentation).
 *   • Public share link `/link/[slug]` (consumed externally; keeps its
 *     own PhoneFrame for the mobile preview).
 *   • HQ admin workspaces (`/hq/*`) — intentionally full-width.
 *   • Developer surfaces (`/dev/chat-playground`, `/dev/status-manager`,
 *     `/dev/frame-mask-test`).
 *   • Demo flows (`/demo/*`).
 *
 * Mobile vs desktop:
 *   PhoneFrame drops its bezel on < sm breakpoints — the mobile user is
 *   already inside a phone. On desktop (>= sm) the bezel paints once
 *   here and stays mounted while children swap.
 *
 * Inner panel uses PhoneFrame's default (`bg-white/60 backdrop-blur-sm`)
 * so PageShell routes and similar surfaces that relied on that backdrop
 * keep looking the same. Pages with their own wallpaper / full-bleed
 * background (NexWelcome, FeedViewer, DemoShell) paint their own fill
 * inside the panel so the backdrop is covered where it should be.
 */
import type { ReactNode } from 'react';
import PhoneFrame from '@/components/PhoneFrame';

export default function ChassisLayout({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame>{children}</PhoneFrame>
    </main>
  );
}
