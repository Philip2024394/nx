"use client";

// NEX Socials — ProfileQuickSheet.
//
// Ported from nexapp's src/components/nex-app/discover/ProfileQuickSheet.tsx.
// Core UX preserved: bottom sheet with richer profile detail.
// NX-specific additions:
//   · "Ask NEX to Connect" is renamed to "Send Invitation" per the
//     sealed NEX Social invitation-flow doctrine (an invitation
//     proposes an actual first-meeting activity — not a Like).
//   · Shows the profile's opted-in intents as chips.
//   · Shows the profile's first-meeting preferences (public venues).
//
// CSS-var dependencies replaced with inline NX orange palette.

import {
  XIcon as X,
  BadgeCheckIcon as BadgeCheck,
  BookmarkIcon as Bookmark,
  SparklesIcon as Sparkles,
} from "./_icons";
import { ACTIVITY_LABEL, INTENT_LABEL } from "./_types";
import type { SocialProfile } from "./_types";

export function ProfileQuickSheet({
  profile,
  onClose,
  onConnect,
}: {
  profile:   SocialProfile | null;
  onClose:   () => void;
  onConnect: (p: SocialProfile) => void;
}) {
  const open = profile !== null;
  return (
    <>
      {/* Backdrop */}
      <div
        aria-hidden
        onClick={onClose}
        className="fixed inset-0 z-50 transition-opacity"
        style={{
          background: "rgba(15, 17, 21, 0.4)",
          opacity: open ? 1 : 0,
          pointerEvents: open ? "auto" : "none",
          transitionDuration: "240ms",
          transitionTimingFunction: "cubic-bezier(0.16,1,0.3,1)",
        }}
      />

      {/* Sheet */}
      <section
        role="dialog"
        aria-modal={open}
        aria-label={profile ? `${profile.first_name} — Discover profile` : "Discover profile"}
        className="fixed inset-x-0 bottom-0 z-[60] mx-auto max-w-md"
        style={{
          background: "#FFF8F0",
          borderRadius: "24px 24px 0 0",
          transform: open ? "translateY(0%)" : "translateY(100%)",
          transitionProperty: "transform",
          transitionDuration: "320ms",
          transitionTimingFunction: "cubic-bezier(0.16,1,0.3,1)",
          boxShadow: "0 -8px 32px -8px rgba(15, 17, 21, 0.25)",
        }}
      >
        {profile && (
          <div className="px-5 pt-4 pb-6">
            {/* Grabber */}
            <div
              className="mx-auto mb-3 h-1 w-10 rounded-full"
              style={{ background: "#D1D5DB" }}
              aria-hidden
            />

            {/* Header row: avatar + identity + close */}
            <div className="flex items-start gap-3">
              <span
                className="grid h-16 w-16 flex-shrink-0 place-items-center overflow-hidden rounded-full"
                style={{ background: "#F3F4F6", border: "3px solid #FFFFFF" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={profile.photo_url} alt="" className="h-full w-full object-cover" />
              </span>
              <div className="flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className="text-[17px] font-black tracking-tight"
                    style={{ color: "#141416" }}
                  >
                    {profile.first_name}
                  </span>
                  {profile.verified && (
                    <BadgeCheck
                      size={16}
                      strokeWidth={2.25}
                      style={{ color: "#FF8A2A" }}
                      aria-label="Verified"
                    />
                  )}
                </div>
                <div className="text-[12px]" style={{ color: "#6B7280" }}>
                  {profile.city}{profile.age ? ` · ${profile.age}` : ""}
                  {profile.distance_km != null && ` · ${profile.distance_km}km`}
                </div>
                {profile.occupation && (
                  <div
                    className="mt-0.5 text-[12px] font-semibold"
                    style={{ color: "#374151" }}
                  >
                    {profile.occupation}
                  </div>
                )}
                {profile.business_info && (
                  <div
                    className="mt-0.5 text-[11px]"
                    style={{ color: "#6B7280" }}
                  >
                    {profile.business_info}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="grid h-8 w-8 place-items-center rounded-full"
                style={{ background: "#F3F4F6", color: "#374151" }}
              >
                <X size={16} strokeWidth={2} />
              </button>
            </div>

            {/* Languages */}
            {profile.languages && profile.languages.length > 0 && (
              <div className="mt-3 text-[11.5px]" style={{ color: "#6B7280" }}>
                {profile.languages.join(" · ")}
              </div>
            )}

            {/* About */}
            {profile.bio && (
              <div className="mt-4">
                <div
                  className="text-[10px] font-bold uppercase tracking-widest"
                  style={{ color: "#6B7280" }}
                >
                  About
                </div>
                <p
                  className="mt-1 text-[13px] leading-[1.5]"
                  style={{ color: "#374151" }}
                >
                  &ldquo;{profile.bio}&rdquo;
                </p>
              </div>
            )}

            {/* Open to (intents) */}
            {profile.social_intents.length > 0 && (
              <div className="mt-4">
                <div
                  className="text-[10px] font-bold uppercase tracking-widest"
                  style={{ color: "#6B7280" }}
                >
                  Open to
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {profile.social_intents.map((i) => (
                    <span
                      key={i}
                      className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                      style={{ background: "#FFF4EC", color: "#B44100" }}
                    >
                      {INTENT_LABEL[i]}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* First meeting */}
            {profile.first_meeting.length > 0 && (
              <div className="mt-4">
                <div
                  className="text-[10px] font-bold uppercase tracking-widest"
                  style={{ color: "#6B7280" }}
                >
                  First meeting
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {profile.first_meeting.map((a) => (
                    <span
                      key={a}
                      className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                      style={{
                        background: "#FFFFFF",
                        color: "#374151",
                        border: "1px solid #E5E7EB",
                      }}
                    >
                      {ACTIVITY_LABEL[a]}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Interests */}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {profile.interests.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                  style={{ background: "#FFF4EC", color: "#B44100" }}
                >
                  {tag}
                </span>
              ))}
            </div>

            {/* Divider */}
            <div className="mt-5 mb-4 h-px" style={{ background: "#E5E7EB" }} />

            {/* Actions */}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onConnect(profile)}
                className="flex w-full items-center justify-center gap-2 rounded-full py-3 text-[13px] font-black transition-transform active:scale-[0.99]"
                style={{
                  background: "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)",
                  color: "#FFFFFF",
                  boxShadow: "0 8px 20px -8px rgba(255,90,0,0.55)",
                }}
              >
                <Sparkles size={16} strokeWidth={2.25} />
                Send Invitation
              </button>
              <button
                type="button"
                className="flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-[12.5px] font-semibold"
                style={{
                  background: "#FFFFFF",
                  color: "#374151",
                  border: "1px solid #D1D5DB",
                }}
              >
                <Bookmark size={14} strokeWidth={2} />
                Save Profile
              </button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
