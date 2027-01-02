"use client";

// NEX Socials — ProfileCard (grid card).
//
// Ported from nexapp's src/components/nex-app/discover/ProfileCard.tsx.
// CSS-var dependencies replaced with inline NX orange palette.

import { BadgeCheckIcon as BadgeCheck } from "./_icons";
import type { SocialProfile } from "./_types";

export function ProfileCard({
  profile, onSelect
}: {
  profile:  SocialProfile;
  onSelect: (p: SocialProfile) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(profile)}
      className="group flex flex-col overflow-hidden rounded-2xl text-left transition-transform active:scale-[0.98]"
      style={{
        background: "#FFFFFF",
        border: "1px solid #E5E7EB",
        boxShadow: "0 1px 2px rgba(15, 17, 21, 0.06), 0 2px 8px -3px rgba(15, 17, 21, 0.10)"
      }}
      aria-label={`${profile.first_name} — ${profile.occupation ?? profile.city}`}
    >
      <div
        className="relative aspect-[4/5] w-full overflow-hidden"
        style={{ background: "#F3F4F6" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={profile.photo_url}
          alt=""
          className="h-full w-full object-cover"
          loading="lazy"
        />
        {/* Online dot */}
        {profile.online && (
          <span
            aria-label="Online"
            className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full"
            style={{ background: "rgba(255,255,255,0.9)" }}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: "#22C55E" }}
            />
          </span>
        )}
      </div>
      <div className="px-2.5 py-2">
        <div className="flex items-center gap-1">
          <span
            className="truncate text-[13px] font-bold"
            style={{ color: "#141416" }}
          >
            {profile.first_name}{profile.age ? `, ${profile.age}` : ""}
          </span>
          {profile.verified && (
            <BadgeCheck
              size={13}
              strokeWidth={2.25}
              style={{ color: "#FF8A2A", flexShrink: 0 }}
              aria-label="Verified"
            />
          )}
        </div>
        <div className="text-[10.5px] leading-tight" style={{ color: "#6B7280" }}>
          {profile.city}
        </div>
        {profile.occupation && (
          <div
            className="mt-0.5 line-clamp-1 text-[10.5px] font-medium leading-tight"
            style={{ color: "#374151" }}
          >
            {profile.occupation}
          </div>
        )}
        <div className="mt-1.5 flex flex-wrap gap-1">
          {profile.interests.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold"
              style={{ background: "#FFF4EC", color: "#B44100" }}
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
    </button>
  );
}
