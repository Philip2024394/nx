"use client";

// NEX Socials — /socials/onboarding.
//
// Sealed 2027-01-02. The 1-minute onboarding flow the owner asked for:
// photo → intents (multi-select) → first-meeting preferences → done.
//
// V1 is a single-screen stub with the intents + first-meeting
// preference chips visible. Claim/identity + photo upload wiring will
// follow when the Supabase schema lands (see project memory:
// project_nex_social_vision_2027-01-02). The UI is intentionally light
// so users can see the doctrine before any backend exists.
//
// Step 0 uses the shared RainbowSelector — owner directive 2027-01-02:
// the same woman/mixed/man rainbow that filters the discover surface
// doubles as the "I am" control during onboarding.

import { useState } from "react";
import Link from "next/link";
import {
  SOCIAL_INTENTS,
  INTENT_LABEL,
  INTENT_TAGLINE,
  FIRST_MEETING_ACTIVITIES,
  ACTIVITY_LABEL,
  INTENT_DEFAULT_ACTIVITIES,
  type DiscoveryCategory,
} from "@/components/socials/_types";
import { RainbowSelector } from "@/components/socials/RainbowSelector";

export default function SocialsOnboardingPage() {
  const [identity, setIdentity] = useState<DiscoveryCategory>("everyone");
  return (
    <div
      className="flex min-h-screen flex-col sm:min-h-full"
      style={{
        backgroundImage:
          "radial-gradient(ellipse at top, #FFF4EC 0%, #FFE8D5 35%, #FFDAB8 70%, #FFC898 100%)",
      }}
    >
      <header className="px-5 pt-6 pb-2">
        <Link
          href="/socials"
          className="text-[11.5px] font-bold"
          style={{ color: "#B44100" }}
        >
          ← Back
        </Link>
        <h1
          className="mt-2 text-[22px] font-black leading-tight tracking-tight"
          style={{ color: "#141416" }}
        >
          Set up your NEX Socials profile
        </h1>
        <p className="mt-1 text-[12.5px]" style={{ color: "#374151" }}>
          Takes about a minute. You can change anything later.
        </p>
      </header>

      {/* Step 0 — I am (shared rainbow gender selector).
          Required before moving on, per owner directive 2027-01-02. */}
      <section className="px-5 pt-4">
        <div
          className="text-[10px] font-black uppercase tracking-widest"
          style={{ color: "#6B7280" }}
        >
          Step 0 · I am
        </div>
        <p className="mt-1 text-[11.5px]" style={{ color: "#374151" }}>
          Pick one. This is how other NEX users will see you on the
          floating discover surface.
        </p>
        <div className="mt-3">
          <RainbowSelector
            value={identity}
            onChange={setIdentity}
            ariaLabel="I am"
          />
        </div>
      </section>

      {/* Step 1 — Intents */}
      <section className="px-5 pt-4">
        <div
          className="text-[10px] font-black uppercase tracking-widest"
          style={{ color: "#6B7280" }}
        >
          Step 1 · Who do you want to meet?
        </div>
        <p className="mt-1 text-[11.5px]" style={{ color: "#374151" }}>
          Pick one or more. You control who sees which intent.
        </p>
        <div className="mt-3 grid gap-2">
          {SOCIAL_INTENTS.map((i) => (
            <label
              key={i}
              className="flex items-start gap-3 rounded-xl px-3 py-2.5"
              style={{
                background: "rgba(255,255,255,0.9)",
                border: "1px solid rgba(15,17,21,0.06)",
              }}
            >
              <input type="checkbox" className="mt-1" aria-label={INTENT_LABEL[i]} />
              <div>
                <div
                  className="text-[13px] font-black"
                  style={{ color: "#141416" }}
                >
                  {INTENT_LABEL[i]}
                </div>
                <div className="text-[11px]" style={{ color: "#374151" }}>
                  {INTENT_TAGLINE[i]}
                </div>
              </div>
            </label>
          ))}
        </div>
      </section>

      {/* Step 2 — First-meeting preferences */}
      <section className="px-5 pt-5">
        <div
          className="text-[10px] font-black uppercase tracking-widest"
          style={{ color: "#6B7280" }}
        >
          Step 2 · Where are you open to meeting?
        </div>
        <p className="mt-1 text-[11.5px]" style={{ color: "#374151" }}>
          These are the public places you are happy to meet someone for the
          first time. Mix and match.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {FIRST_MEETING_ACTIVITIES.map((a) => {
            const isDefault = INTENT_DEFAULT_ACTIVITIES.dating.includes(a)
              || INTENT_DEFAULT_ACTIVITIES.friendship.includes(a)
              || INTENT_DEFAULT_ACTIVITIES.business.includes(a)
              || INTENT_DEFAULT_ACTIVITIES.activities.includes(a);
            return (
              <button
                key={a}
                type="button"
                className="rounded-full px-3 py-1.5 text-[11.5px] font-semibold"
                style={{
                  background: isDefault ? "#FFF4EC" : "#FFFFFF",
                  color: isDefault ? "#B44100" : "#374151",
                  border: isDefault
                    ? "1px solid rgba(255,138,42,0.40)"
                    : "1px solid #E5E7EB",
                }}
              >
                {ACTIVITY_LABEL[a]}
              </button>
            );
          })}
        </div>
      </section>

      {/* Primary CTA — static for v1 (no backend yet) */}
      <section className="mt-auto px-5 pb-8 pt-6">
        <Link
          href="/socials/discover"
          className="flex w-full items-center justify-center gap-2 rounded-full py-3 text-[13px] font-black"
          style={{
            background: "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)",
            color: "#FFFFFF",
            boxShadow: "0 12px 28px -10px rgba(255,90,0,0.55)",
          }}
        >
          Start discovering
        </Link>
        <p
          className="mt-2 text-center text-[10.5px]"
          style={{ color: "#6B7280" }}
        >
          V1 preview — selections are not yet saved to your account.
        </p>
      </section>
    </div>
  );
}
