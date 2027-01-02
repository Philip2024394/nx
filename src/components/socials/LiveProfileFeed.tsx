"use client";

// NEX Socials — LiveProfileFeed.
//
// Ported from nexapp's src/components/nex-app/discover/LiveProfileFeed.tsx.
// Retyped to SocialProfile. Filter expanded: on top of the existing
// category filter (female/everyone/male) and free-text query, we now
// filter by `social_intent` — only profiles that have opted into the
// currently selected intent show up. Empty intent = no filter.

import { useEffect, useMemo, useState } from "react";
import { MOCK_SOCIAL_PROFILES } from "./_mock_profiles";
import type { DiscoveryCategory, SocialIntent, SocialProfile } from "./_types";
import { ProfileCard } from "./ProfileCard";

const VISIBLE_COUNT = 6;                // 2 cols × 3 rows on mobile
const ROTATE_INTERVAL_MS = 4200;

export function LiveProfileFeed({
  category,
  intent,
  query,
  onSelect,
}: {
  category: DiscoveryCategory;
  intent?:  SocialIntent;
  query:    string;
  onSelect: (p: SocialProfile) => void;
}) {
  // Pool of profiles matching the current category + intent + query
  const pool = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MOCK_SOCIAL_PROFILES.filter((p) => {
      // Category (gender) filter — "everyone" = pass
      if (category === "female" && p.gender !== "female") return false;
      if (category === "male"   && p.gender !== "male")   return false;
      // Intent filter — profile must have opted into this intent
      if (intent && !p.social_intents.includes(intent)) return false;
      // Free-text query
      if (!q) return true;
      return (
        p.first_name.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        (p.occupation ?? "").toLowerCase().includes(q) ||
        p.interests.some((i) => i.toLowerCase().includes(q))
      );
    });
  }, [category, intent, query]);

  const [visibleIds, setVisibleIds] = useState<string[]>([]);
  const [rotatingSlot, setRotatingSlot] = useState<number | null>(null);

  // Seed visible list whenever pool changes
  useEffect(() => {
    setVisibleIds(pool.slice(0, VISIBLE_COUNT).map((p) => p.id));
    setRotatingSlot(null);
  }, [pool]);

  // Rotate one slot every interval — only if pool > visible
  useEffect(() => {
    if (pool.length <= VISIBLE_COUNT) return;
    const id = setInterval(() => {
      setVisibleIds((current) => {
        const slot = Math.floor(Math.random() * current.length);
        setRotatingSlot(slot);
        const notVisible = pool.filter((p) => !current.includes(p.id));
        if (notVisible.length === 0) return current;
        const incoming = notVisible[Math.floor(Math.random() * notVisible.length)]!;
        const next = [...current];
        window.setTimeout(() => {
          setVisibleIds((c) => {
            const swap = [...c];
            swap[slot] = incoming.id;
            return swap;
          });
          window.setTimeout(() => setRotatingSlot(null), 260);
        }, 260);
        return next;
      });
    }, ROTATE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [pool]);

  const visibleProfiles = visibleIds
    .map((id) => pool.find((p) => p.id === id))
    .filter((p): p is SocialProfile => p != null);

  if (visibleProfiles.length === 0) {
    return (
      <div className="mt-6 px-6 text-center">
        <p className="text-[13px]" style={{ color: "#6B7280" }}>
          No matches yet. Try a different search or switch category.
        </p>
      </div>
    );
  }

  return (
    <section className="mt-4 px-4">
      <div className="grid grid-cols-2 gap-3">
        {visibleProfiles.map((p, i) => (
          <div
            key={`${p.id}-${i}`}
            className="nex-fade-slot"
            style={{
              opacity: rotatingSlot === i ? 0 : 1,
              transform: rotatingSlot === i ? "translateY(6px)" : "translateY(0)",
              transition: "opacity 260ms ease, transform 260ms ease",
            }}
          >
            <ProfileCard profile={p} onSelect={onSelect} />
          </div>
        ))}
      </div>
    </section>
  );
}
