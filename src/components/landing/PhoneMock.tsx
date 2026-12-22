'use client';

/**
 * PhoneMock — iPhone marketing chassis wrapping the REAL
 * `PersonalDestination` component in preview mode.
 *
 * Owner directive (2026-12-18): "The landing page is a window into the
 * real product, not a parallel version of the product." Every screen
 * and UI element inside the chassis is production code, hydrated with
 * Alex's real seed data. All mutations are suppressed via the
 * preview-mode context — see `src/lib/preview-mode.tsx` — so the
 * landing visitor cannot send messages, add to a basket, submit a
 * quote request or accept a connection invite against Alex's live
 * account.
 *
 * The chassis itself (rounded shell, side buttons, dynamic island,
 * shadow halo) is approved marketing framing. It is NOT part of the
 * real NEX UI — the live `/alex` destination has no phone frame —
 * but it visually signals that the preview depicts a personal
 * digital destination on a device.
 *
 * Variants set the initial tab only. Taps on SHOP / PROFILE / ABOUT /
 * LOCATION inside the chassis switch the content within the frame;
 * they never navigate away from the landing page.
 *
 *   `chat`        — boots on CHAT (the default surface)
 *   `shop`        — boots on SHOP
 *   `destination` — boots on PROFILE (the owner's identity card)
 *   `about`       — boots on ABOUT
 */

import type { NexUser, Product } from '@/lib/types';
import type { ScriptedMessage } from '@/lib/preview-mode';
import type { ContactRow } from '@/components/ContactsDrawer';
import type { loadMenuPackages, loadMenuInbox } from '@/lib/menu/actions';
import PersonalDestination from '@/components/PersonalDestination';

type Variant = 'chat' | 'shop' | 'destination' | 'about';
type Tab = 'chat' | 'shop' | 'profile' | 'about' | 'location';

export default function PhoneMock({
  variant,
  ariaLabel,
  owner,
  visitor,
  products,
  scriptedMessages,
  demoContacts,
  contactsOpenInitially,
  packagesSnapshot,
  inboxSnapshot,
  linkToDemo: _linkToDemo = true,
}: {
  variant: Variant;
  ariaLabel: string;
  /** Real seed owner (Alex) — passed in by the server-component landing page. */
  owner: NexUser;
  /** Guest visitor identity minted by `getOrCreateVisitor` on the server. */
  visitor: NexUser;
  /** Owner's real published products — same query as the live `/[slug]` route. */
  products: Product[];
  /**
   * Optional scripted chat conversation. When provided AND variant is
   * 'chat', the real ChatView inside PersonalDestination seeds its
   * initial messages from this array instead of showing the empty
   * first-arrival thread. Used only by the landing-page hero mock.
   */
  scriptedMessages?: ScriptedMessage[];
  /**
   * Optional mock contacts rendered inside the ContactsDrawer when it
   * opens. Paired with `contactsOpenInitially` on the Personal
   * Destination section so the preview phone shows a populated contacts
   * page, letting landing visitors "feel what it's like with contacts".
   */
  demoContacts?: ContactRow[];
  /** Boots the ContactsDrawer open on first render in preview mode. */
  contactsOpenInitially?: boolean;
  /**
   * Pre-resolved Packages payload (loadMenuPackages). Passed through from
   * the server-component landing page so the preview chassis renders the
   * real PackagesBody with seeded data and makes no runtime network call.
   * Honours the owner-sealed 2026-12-18 preview-mode doctrine.
   */
  packagesSnapshot?: Awaited<ReturnType<typeof loadMenuPackages>>;
  /**
   * Pre-resolved Inbox payload (loadMenuInbox). Same pattern as
   * packagesSnapshot — pre-resolved on the server so the preview chassis's
   * MenuPageLiveBody can show real conversations for the current visitor
   * cookie without hitting the server-action over the network.
   */
  inboxSnapshot?: Awaited<ReturnType<typeof loadMenuInbox>>;
  /** Preserved for API compatibility. Currently unused — the caller renders its own "Open live demo" affordance beside the mock. */
  linkToDemo?: boolean;
}) {
  const initialTab: Tab =
    variant === 'shop' ? 'shop' :
    variant === 'destination' ? 'profile' :
    variant === 'about' ? 'about' :
    'chat';

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      /* Mobile (< 640px, owner directive 2026-12-19): the iPhone chrome
         is dropped — a phone user doesn't need a picture-of-a-phone
         around the preview. From sm: upward the full chassis shell is
         restored (black bezel, rounded corners, device shadow). The
         positioned `relative` wrapper is kept on every size because
         the chassis-containment work (see PersonalDestination preview
         overlays) relies on it as a positioned ancestor for the
         `absolute inset-0` overlays. */
      className="relative mx-auto w-[280px] sm:w-[300px] sm:rounded-[2.4rem] sm:bg-ink-900 sm:p-[7px] sm:shadow-[0_30px_80px_-20px_rgba(10,11,16,0.45),0_12px_32px_-12px_rgba(255,114,0,0.25)]"
    >
      {/* iPhone side buttons — device chrome, not NEX chrome.
          Hidden on mobile per owner directive — same reason as the
          outer bezel: redundant on a device that IS a phone. */}
      <div className="hidden sm:block absolute left-[-3px] top-24 w-[3px] h-10 rounded-l bg-ink-800" aria-hidden="true" />
      <div className="hidden sm:block absolute left-[-3px] top-40 w-[3px] h-16 rounded-l bg-ink-800" aria-hidden="true" />
      <div className="hidden sm:block absolute right-[-3px] top-32 w-[3px] h-14 rounded-r bg-ink-800" aria-hidden="true" />

      {/* Chassis screen. The REAL `PersonalDestination` renders inside.
          Aspect ratio + overflow-hidden clip anything the live app
          would otherwise paint beyond the device bounds.
          On mobile the aggressive `rounded-[2rem]` iPhone-screen
          curve relaxes to a plain rounded-xl — matches the dropped
          outer bezel. Containment behaviour is unchanged (still
          `relative overflow-hidden`), so the chassis-contained
          overlays (sign-out dialog, contacts drawer, status viewer)
          continue to attach to this element. */}
      <div
        className="relative overflow-hidden rounded-xl sm:rounded-[2rem] aspect-[9/19.5] flex flex-col bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "image-set(url('/nex-wallpaper-phone.webp') type('image/webp'), url('/nex-wallpaper-phone.png') type('image/png'))" }}
      >
        {/* iPhone dynamic island (device chrome, not NEX chrome).
            Sits on top of the destination so it reads like a device
            notch rather than part of the UI below it.
            Hidden on mobile — same reason as the rest of the frame. */}
        <div
          className="hidden sm:block absolute top-2 left-1/2 -translate-x-1/2 z-30 w-[88px] h-[22px] rounded-full bg-ink-900"
          aria-hidden="true"
        />

        {/* THE REAL NEX DESTINATION — not a mock. Preview mode blocks
            all writes (fetch POST/PATCH/DELETE + IndexedDB) via the
            PreviewModeProvider inside PersonalDestination. */}
        <PersonalDestination
          owner={owner}
          visitor={visitor}
          products={products}
          preview
          initialTab={initialTab}
          scriptedMessages={scriptedMessages}
          demoContacts={demoContacts}
          contactsOpenInitially={contactsOpenInitially}
          packagesSnapshot={packagesSnapshot}
          inboxSnapshot={inboxSnapshot}
        />
      </div>
    </div>
  );
}
