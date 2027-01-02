// NEX Socials — /socials (home).
//
// Sealed 2027-01-02. Rewritten to match the owner-approved mockup
// (Cinematic nightscape background + overlay layout). Layout:
//
//   · Top bar: NEX badge + title + subtitle + search + menu
//   · Hero: "Connect · Share · Discover" + tagline
//   · Photo showthrough (the city-park nightscape beneath the overlay)
//   · Floating decorative social icons (thumbs/heart/users/share)
//   · Primary CTA: Explore Socials → /socials/discover
//   · 1×4 intent row: Friends / Dating / Business / Live
//   · "Be part of something bigger" banner → /socials/onboarding
//
// Background: /socials/landing-bg.png (public/socials/).
// Chassis auto-mounts PhoneFrame + GlobalFooter, so the page itself
// stops above the footer.

import Link from "next/link";
import {
  SearchIcon,
  MenuIcon,
  ArrowRightIcon,
  ChevronRightIcon,
  UsersIcon,
  HeartIcon,
  ThumbsUpIcon,
  ShareIcon,
  BriefcaseIcon,
  SparklesIcon,
} from "@/components/socials/_icons";

export const dynamic = "force-dynamic";

// Glass-tile action — shared visual for the 3x2 grid exactly as the
// owner-provided mockup: dark rounded rectangle, bright orange rim,
// orange icon stacked above a bold white label. Compact height so the
// whole landing page fits inside the locked 9:19.5 phone panel with
// no inner scroll.
function ActionTile({
  href,
  icon,
  label,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="group relative flex flex-col items-center justify-center gap-1.5 rounded-2xl py-3.5 text-center transition-transform active:scale-[0.97]"
      style={{
        background:
          "linear-gradient(180deg, rgba(20,26,48,0.85) 0%, rgba(8,12,28,0.92) 100%)",
        border: "1px solid rgba(255,138,42,0.6)",
        boxShadow:
          "0 8px 22px -12px rgba(255,138,42,0.5), inset 0 1px 0 rgba(255,255,255,0.05)",
      }}
    >
      <span
        aria-hidden
        className="grid place-items-center"
        style={{ color: "#FF8A2A" }}
      >
        {icon}
      </span>
      <span className="text-[11px] font-black tracking-tight text-white">
        {label}
      </span>
    </Link>
  );
}

// Decorative floating social glyph (absolute positioned, non-interactive).
// Sized to match the mockup — ~46px diameter with a soft white halo + a
// warm orange-cast glow so they read against the nightscape.
function FloatingGlyph({
  top,
  left,
  right,
  bg,
  size = 46,
  children,
}: {
  top: string;
  left?: string;
  right?: string;
  bg: string;
  size?: number;
  children: React.ReactNode;
}) {
  return (
    <div
      aria-hidden
      className="absolute grid place-items-center rounded-full"
      style={{
        top,
        left,
        right,
        width: size,
        height: size,
        background: bg,
        color: "#FFFFFF",
        boxShadow:
          "0 8px 20px -4px rgba(0,0,0,0.6), 0 0 0 3px rgba(255,255,255,0.10), 0 0 22px -4px rgba(255,138,42,0.35)",
      }}
    >
      {children}
    </div>
  );
}

export default function SocialsHomePage() {
  return (
    <div
      className="relative flex min-h-screen flex-col overflow-hidden text-white sm:min-h-full"
      style={{ backgroundColor: "#060A18" }}
    >
      {/* Background image — cinematic nightscape. */}
      <div
        aria-hidden
        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: "url('/socials/landing-bg.png')",
        }}
      />

      {/* Darkening overlay so text + tiles stay legible over the photo. */}
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(4,8,22,0.72) 0%, rgba(4,8,22,0.30) 22%, rgba(4,8,22,0.20) 42%, rgba(4,8,22,0.70) 72%, rgba(4,8,22,0.96) 100%)",
        }}
      />

      {/* Foreground content.
          Top padding clears the iPhone dynamic island on desktop
          (PhoneFrame paints the island at top-2 + h-22px = 30px).
          On mobile the chassis drops the bezel + island so mobile
          uses a smaller pad. */}
      <div className="relative z-10 flex flex-1 flex-col">
        {/* Top bar */}
        <header className="flex items-center gap-3 px-4 pt-3 sm:pt-11">
          <div
            className="grid h-11 w-11 place-items-center rounded-2xl"
            style={{
              background: "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)",
              boxShadow: "0 8px 20px -6px rgba(255,90,0,0.6)",
            }}
          >
            <span className="text-[20px] font-black leading-none text-white">
              N
            </span>
          </div>
          <div className="flex-1">
            <div className="text-[17px] font-black leading-tight text-white">
              NEX <span style={{ color: "#FF8A2A" }}>Socials</span>
            </div>
            <div
              className="text-[9.5px] leading-tight"
              style={{ color: "rgba(255,255,255,0.75)" }}
            >
              new business · new friends · new relationship
            </div>
          </div>
          <button
            aria-label="Search"
            className="grid h-9 w-9 place-items-center rounded-full"
            style={{
              background: "rgba(10,14,32,0.65)",
              border: "1px solid rgba(255,255,255,0.14)",
              color: "#FFFFFF",
            }}
          >
            <SearchIcon size={15} strokeWidth={2.25} />
          </button>
          <button
            aria-label="Menu"
            className="grid h-9 w-9 place-items-center rounded-full"
            style={{
              background: "rgba(10,14,32,0.65)",
              border: "1px solid rgba(255,255,255,0.14)",
              color: "#FFFFFF",
            }}
          >
            <MenuIcon size={15} strokeWidth={2.25} />
          </button>
        </header>

        {/* Hero title */}
        <section className="px-4 pb-2 pt-3 text-center">
          <h1 className="text-[26px] font-black leading-[1.1] tracking-tight text-white">
            Connect <span style={{ color: "#FF8A2A" }}>·</span>{" "}
            <span style={{ color: "#FF8A2A" }}>Share</span>{" "}
            <span style={{ color: "#FF8A2A" }}>·</span> Discover
          </h1>
          <p
            className="mx-auto mt-2 max-w-[260px] text-[12px] leading-snug"
            style={{ color: "rgba(255,255,255,0.88)" }}
          >
            Your world. Your community.
            <br />
            All in one place.
          </p>
        </section>

        {/* Photo showthrough band with floating social glyphs.
            Glyphs match mockup: blue thumbs-up top-left, red heart
            mid-left, blue users top-right, blue share mid-right. */}
        <div className="relative h-[160px]">
          <FloatingGlyph
            top="4px"
            left="12px"
            size={44}
            bg="linear-gradient(135deg, #2A2F3A 0%, #0B0D12 100%)"
          >
            <ThumbsUpIcon size={20} strokeWidth={2.25} />
          </FloatingGlyph>
          <FloatingGlyph
            top="58px"
            left="30px"
            size={34}
            bg="linear-gradient(135deg, #FF3D5E 0%, #B0153A 100%)"
          >
            <HeartIcon size={16} strokeWidth={2.25} fill="#FFFFFF" />
          </FloatingGlyph>
          <FloatingGlyph
            top="4px"
            right="12px"
            size={44}
            bg="linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)"
          >
            <UsersIcon size={20} strokeWidth={2.25} />
          </FloatingGlyph>
          <FloatingGlyph
            top="58px"
            right="30px"
            size={38}
            bg="linear-gradient(135deg, #FFD54A 0%, #F5A624 100%)"
          >
            <ShareIcon size={18} strokeWidth={2.25} />
          </FloatingGlyph>
        </div>

        {/* Primary CTA — Explore Socials. `mt-auto` anchors this + the
            grid + the banner as a single block at the bottom of the
            phone panel. pb-4 = 16px gap between this CTA and the
            action-tile grid directly below. */}
        <section className="mt-auto px-4 pb-4">
          <Link
            href="/socials/discover"
            className="flex w-full items-center justify-center gap-2 rounded-full py-3 text-[14px] font-black transition-transform active:scale-[0.99]"
            style={{
              background: "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)",
              color: "#FFFFFF",
              boxShadow:
                "0 14px 30px -10px rgba(255,90,0,0.7), 0 0 0 4px rgba(255,138,42,0.14)",
            }}
          >
            <UsersIcon size={16} strokeWidth={2.5} />
            Explore Socials
            <ArrowRightIcon size={15} strokeWidth={2.5} />
          </Link>
        </section>

        {/* 1×4 intent row — the four originally-agreed NEX Socials
            destinations (sealed in earlier discussions):
              Friends · Dating · Business · Live
            Friends + Dating both route into /socials/discover (the
            floating-profiles surface) so they share the rainbow
            gender selector. Business keeps the same floating surface
            (intent-scoped); Live goes to its own /live destination.
            Bottom anchoring lives on the CTA section above (mt-auto),
            so this block + the banner below sit tight against it. */}
        <section className="px-3 pb-2">
          <div className="grid grid-cols-4 gap-2">
            <ActionTile
              href="/socials/discover?intent=friendship"
              label="Friends"
              icon={<UsersIcon size={22} strokeWidth={2.25} />}
            />
            <ActionTile
              href="/socials/discover?intent=dating"
              label="Dating"
              icon={<HeartIcon size={22} strokeWidth={2.25} />}
            />
            <ActionTile
              href="/socials/discover?intent=business"
              label="Business"
              icon={<BriefcaseIcon size={22} strokeWidth={2.25} />}
            />
            <ActionTile
              href="/live"
              label="Live"
              icon={<SparklesIcon size={22} strokeWidth={2.25} />}
            />
          </div>
        </section>

        {/* "Be part of something bigger" banner */}
        <section className="px-3 pb-2">
          <Link
            href="/socials/onboarding"
            className="flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-transform active:scale-[0.99]"
            style={{
              background:
                "linear-gradient(180deg, rgba(20,26,48,0.85) 0%, rgba(8,12,28,0.92) 100%)",
              border: "1px solid rgba(255,138,42,0.5)",
              boxShadow:
                "0 10px 26px -12px rgba(255,138,42,0.55), inset 0 1px 0 rgba(255,255,255,0.05)",
            }}
          >
            <span
              className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-xl"
              style={{
                background:
                  "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)",
                boxShadow: "0 4px 12px -4px rgba(255,90,0,0.65)",
              }}
            >
              <span className="text-[15px] font-black leading-none text-white">
                N
              </span>
            </span>
            <div className="flex-1">
              <div className="text-[13px] font-black tracking-tight text-white">
                Be part of something bigger.
              </div>
              <div
                className="text-[10.5px] leading-snug"
                style={{ color: "rgba(255,255,255,0.80)" }}
              >
                Connect. Share. Belong.
              </div>
            </div>
            <span style={{ color: "rgba(255,255,255,0.75)" }}>
              <ChevronRightIcon size={18} strokeWidth={2.25} />
            </span>
          </Link>
        </section>

      </div>
    </div>
  );
}
