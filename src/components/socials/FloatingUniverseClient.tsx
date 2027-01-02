"use client";

// NEX Socials — FloatingUniverseClient.
//
// Full-screen floating discovery universe. Sealed 2027-01-02.
//
// Pipeline:
//   1. Pool is filtered from MOCK_SOCIAL_PROFILES by DiscoveryCategory
//      (female/everyone/male) and optional SocialIntent.
//   2. N cards are selected and placed at deterministic slot positions
//      distributed across three depth layers (0 = far/blurred, 2 = near).
//   3. Each card drifts gently via a rAF-driven transform on the
//      wrapper ref — no React re-renders per frame.
//   4. Tap → ProfileQuickSheet opens with richer detail.
//   5. Send Invitation → push a local Invitation record (localStorage
//      for v1) and show a confirmation. V2 writes to Supabase.
//
// Intent is optional — when no intent is selected, profiles from ALL
// four intents appear. When an intent is picked, only profiles that
// have opted into that intent are shown (and the activity-badge
// colouring subtly shifts to hint at the intent).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import NexMenuDrawer, { SignInNotice } from "@/components/NexMenuDrawer";
import { MenuIcon } from "./_icons";
import {
  FloatingProfileCard,
  type CardController,
} from "./FloatingProfileCard";
import { ProfileQuickSheet } from "./ProfileQuickSheet";
import { RainbowSelector } from "./RainbowSelector";
import { MOCK_SOCIAL_PROFILES } from "./_mock_profiles";
import {
  type DiscoveryCategory,
  type SocialIntent,
  type SocialProfile,
} from "./_types";

// Depth layer → card size in px
const SIZE_BY_DEPTH: Record<0 | 1 | 2, number> = { 0: 92, 1: 120, 2: 150 };

// Slot = a fixed (x%, y%) anchor + depth layer + rotation seed.
// A generous staggered grid so cards don't stack.
type Slot = {
  id: string;
  xPct: number;       // 0..100 of field width
  yPct: number;       // 0..100 of field height
  depth: 0 | 1 | 2;
  rotSeed: number;    // base rotation in deg
  driftSeed: number;  // phase offset for the idle drift
};

const SLOTS: Slot[] = [
  // Top row — mostly far/blurred
  { id: "s0",  xPct: 12, yPct: 14, depth: 0, rotSeed: -4, driftSeed: 0.0 },
  { id: "s1",  xPct: 48, yPct: 10, depth: 1, rotSeed:  3, driftSeed: 0.3 },
  { id: "s2",  xPct: 82, yPct: 18, depth: 0, rotSeed: -2, driftSeed: 0.6 },
  // Mid row — mostly near
  { id: "s3",  xPct: 22, yPct: 38, depth: 2, rotSeed:  2, driftSeed: 0.9 },
  { id: "s4",  xPct: 58, yPct: 34, depth: 2, rotSeed: -3, driftSeed: 1.2 },
  { id: "s5",  xPct: 88, yPct: 44, depth: 1, rotSeed:  4, driftSeed: 1.5 },
  // Lower row — mixed
  { id: "s6",  xPct: 14, yPct: 62, depth: 1, rotSeed:  1, driftSeed: 1.8 },
  { id: "s7",  xPct: 46, yPct: 58, depth: 2, rotSeed: -5, driftSeed: 2.1 },
  { id: "s8",  xPct: 78, yPct: 68, depth: 1, rotSeed:  3, driftSeed: 2.4 },
  // Bottom row — far
  { id: "s9",  xPct: 28, yPct: 82, depth: 0, rotSeed: -3, driftSeed: 2.7 },
  { id: "s10", xPct: 64, yPct: 84, depth: 0, rotSeed:  2, driftSeed: 3.0 },
];

const INVITATION_LS_KEY = "nex-social-invitations-v1";

export function FloatingUniverseClient({
  initialIntent = null,
}: {
  initialIntent?: SocialIntent | null;
}) {
  const router = useRouter();

  const [category, setCategory] = useState<DiscoveryCategory>("everyone");
  const [intent,   setIntent]   = useState<SocialIntent | null>(initialIntent);
  const [selected, setSelected] = useState<SocialProfile | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [invitationToast, setInvitationToast] = useState<string | null>(null);

  // Menu-drawer state — owner-sealed 2027-01-02: /socials/discover
  // opts out of the shared GlobalFooter (floating universe needs the
  // full viewport), so the shared NexMenuDrawer hamburger that
  // normally lives in the footer is mounted here instead via a
  // dedicated top-right trigger.
  const [menuOpen, setMenuOpen] = useState(false);
  const [signInNotice, setSignInNotice] = useState(false);

  // Client-mount gate for the top-right menu trigger. Extensions
  // (password managers, writing assistants) commonly inject nodes
  // next to focusable elements BEFORE React hydrates, which produced
  // a reliable hydration mismatch here. Rendering the button only
  // after mount guarantees server HTML = initial client HTML — the
  // button simply appears once React takes over. Zero SSR value
  // lost because the button has no content to crawl or link to.
  const [menuMounted, setMenuMounted] = useState(false);
  useEffect(() => { setMenuMounted(true); }, []);

  // ── Filtered pool ────────────────────────────────────────────────
  const pool = useMemo(() => {
    return MOCK_SOCIAL_PROFILES.filter((p) => {
      if (dismissed.has(p.id)) return false;
      if (category === "female" && p.gender !== "female") return false;
      if (category === "male"   && p.gender !== "male")   return false;
      if (intent && !p.social_intents.includes(intent)) return false;
      return true;
    });
  }, [category, intent, dismissed]);

  // ── Assign visible profiles to slots (stable within a filter) ───
  const assignment = useMemo<Array<{ slot: Slot; profile: SocialProfile }>>(() => {
    const out: Array<{ slot: Slot; profile: SocialProfile }> = [];
    for (let i = 0; i < SLOTS.length && i < pool.length; i++) {
      out.push({ slot: SLOTS[i]!, profile: pool[i]! });
    }
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, intent, dismissed]);

  // ── Drift loop (rAF, direct DOM transform, no re-renders) ────────
  const fieldRef    = useRef<HTMLDivElement | null>(null);
  const cardElsRef  = useRef<Map<string, HTMLDivElement>>(new Map());
  const cardCtrlRef = useRef<Map<string, CardController>>(new Map());

  const onMount = useCallback((slotId: string, el: HTMLDivElement, ctrl: CardController) => {
    cardElsRef.current.set(slotId, el);
    cardCtrlRef.current.set(slotId, ctrl);
  }, []);
  const onUnmount = useCallback((slotId: string) => {
    cardElsRef.current.delete(slotId);
    cardCtrlRef.current.delete(slotId);
  }, []);

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    function tick(now: number) {
      const t = (now - start) / 1000;
      const field = fieldRef.current;
      if (field) {
        const w = field.clientWidth;
        const h = field.clientHeight;
        for (const { slot, profile } of assignment) {
          const el = cardElsRef.current.get(slot.id);
          if (!el) continue;
          const size = SIZE_BY_DEPTH[slot.depth];
          const baseX = (slot.xPct / 100) * w - size / 2;
          const baseY = (slot.yPct / 100) * h - size / 2;
          // Gentle sinusoidal drift; amplitude scales slightly with depth
          const amp = slot.depth === 0 ? 10 : slot.depth === 1 ? 7 : 5;
          const dx  = Math.sin(t * 0.5 + slot.driftSeed) * amp;
          const dy  = Math.cos(t * 0.4 + slot.driftSeed) * amp * 0.7;
          el.style.transform = `translate3d(${baseX + dx}px, ${baseY + dy}px, 0)`;
          void profile;
        }
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [assignment]);

  // ── Connect dispatch ─────────────────────────────────────────────
  //
  // Owner workstream (project_nx_socials_connection_chat_workstream,
  // sealed 2027-01-02): Connect → POST /api/socials/connect → land the
  // user inside /chat/<id> with the opener already seeded.
  //
  // The backend requires the target profile.id to resolve to a real
  // NexUser via getUser(). The mock profiles in _mock_profiles.ts use
  // synthetic IDs, so the real two-account E2E requires those mocks to
  // be swapped for Socials-enabled live users (BLOCKED on that data
  // swap — see the final report). For now the client attempts the POST
  // and transparently falls back to the legacy local-only invitation
  // toast when the server refuses (not_found / intent_disabled).
  const handleConnect = useCallback((
    profile: SocialProfile,
    payload?: {
      activity: import("./_types").FirstMeetingActivity;
      note:     string;
      when?:    string;
    },
  ) => {
    // Map the discovery intent set {dating,friendship,business,activities}
    // onto the connect-endpoint set {dating,friends,business}. Activities
    // is closest to friends per the sealed 4-destination doctrine; Live
    // is a follow-up scope and not routed here.
    const rawIntent: SocialIntent =
      intent ?? profile.social_intents[0] ?? "friendship";
    const endpointIntent: "dating" | "friends" | "business" =
      rawIntent === "dating" ? "dating"
      : rawIntent === "business" ? "business"
      : "friends";

    const chosenActivity = payload?.activity ?? profile.first_meeting[0] ?? "coffee";
    const chosenNote = payload?.note ?? "";
    const chosenWhen = payload?.when ?? "";

    const fallbackToast = () => {
      if (typeof window === "undefined") return;
      try {
        const existing = JSON.parse(
          window.localStorage.getItem(INVITATION_LS_KEY) ?? "[]",
        );
        const record = {
          id: `inv_${Date.now()}`,
          to_profile_id: profile.id,
          to_first_name: profile.first_name,
          intent: rawIntent,
          proposed_activity: chosenActivity,
          proposed_when: chosenWhen || null,
          note: chosenNote,
          sent_at: new Date().toISOString(),
          status: "pending",
          expires_at: new Date(Date.now() + 1000 * 60 * 60 * 72).toISOString(),
        };
        const next = Array.isArray(existing) ? [...existing, record] : [record];
        window.localStorage.setItem(INVITATION_LS_KEY, JSON.stringify(next));
      } catch {
        /* quota */
      }
      setInvitationToast(`Invitation sent to ${profile.first_name}`);
      window.setTimeout(() => setInvitationToast(null), 2600);
    };

    setSelected(null);

    fetch("/api/socials/connect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        userId: profile.id,
        intent: endpointIntent,
        activity: chosenActivity,
        when: chosenWhen || null,
        note: chosenNote,
      }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json() as Promise<{ conversationId: string }>;
      })
      .then((data) => {
        if (data?.conversationId) {
          router.push(`/chat/${data.conversationId}`);
        } else {
          fallbackToast();
        }
      })
      .catch(() => {
        // Mock profile IDs don't resolve to real users — keep the
        // legacy local-only experience rather than crashing.
        fallbackToast();
      });
  }, [intent, router]);

  return (
    <div
      className="relative flex h-full w-full flex-col bg-cover bg-center bg-no-repeat"
      style={{
        backgroundImage: "url('/socials/discover-bg.png')",
        backgroundColor: "#060A18",
      }}
    >
      {/* Top-right menu trigger — mirrors the shared hamburger the
          GlobalFooter usually provides. /socials/discover hides the
          footer (floating universe is full-viewport), so the menu
          needs its own on-surface entry point. Gated on `menuMounted`
          so the initial server + client HTML match identically and
          extensions can't wedge themselves into the hydration pass. */}
      {menuMounted && (
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          className="absolute right-3 top-3 z-30 grid h-9 w-9 place-items-center rounded-full sm:top-11"
          style={{
            background: "rgba(10,14,32,0.70)",
            border: "1px solid rgba(255,255,255,0.20)",
            color: "#FFFFFF",
            boxShadow: "0 8px 20px -6px rgba(0,0,0,0.55)",
          }}
        >
          <MenuIcon size={16} strokeWidth={2.25} />
        </button>
      )}

      {/* Rainbow gender selector. Owner-sealed 2027-01-02:
          replaces the previous DiscoverySelector + intent-pill row
          AND the back button (chassis owns the top-right menu, so no
          extra header chrome is needed on this surface). Three arced
          circles — Woman · Mixed · Man — drive the `category` filter
          and (per the same directive) are the same control that
          dating onboarding will use when a new user picks which one
          they are. Top padding clears the phone earpiece/dynamic
          island so the arc apex doesn't collide with the notch.
          Hidden for `intent=business` — the owner-sealed rule is
          that the business floating page shows profiles only (no
          gender filter), since business discovery is not
          gender-scoped. */}
      {intent !== "business" && (
        <div className="relative z-20 px-3 pt-16 pb-4 sm:pt-20">
          <RainbowSelector value={category} onChange={setCategory} />
        </div>
      )}

      {/* Floating field */}
      <div
        ref={fieldRef}
        className="relative flex-1 overflow-hidden"
      >
        {assignment.length === 0 && (
          <div className="grid h-full place-items-center px-8 text-center">
            <p className="text-[13px]" style={{ color: "rgba(255,255,255,0.80)" }}>
              No profiles match this filter yet. Try switching category or intent.
            </p>
          </div>
        )}

        {assignment.map(({ slot, profile }) => (
          <FloatingProfileCard
            key={slot.id}
            slotId={slot.id}
            profile={profile}
            size={SIZE_BY_DEPTH[slot.depth]}
            rotation={slot.rotSeed}
            depth={slot.depth}
            selected={selected?.id === profile.id}
            dismissing={false}
            onPressStart={() => { /* parent press-state not used in v1 */ }}
            onPressEnd={(wasQuickTap) => {
              if (wasQuickTap) setSelected(profile);
            }}
            onDismiss={() => setDismissed((s) => new Set(s).add(profile.id))}
            onDragStart={() => { /* drag feedback deferred to v1.1 */ }}
            onDrag={() => { /* ditto */ }}
            onFling={() => { /* ditto */ }}
            onMount={(el, ctrl) => onMount(slot.id, el, ctrl)}
            onUnmount={() => onUnmount(slot.id)}
          />
        ))}
      </div>

      {/* Invitation confirmation toast */}
      {invitationToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-x-0 bottom-6 z-[70] mx-auto w-fit max-w-[90%] rounded-full px-4 py-2 text-[12.5px] font-bold"
          style={{
            background: "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)",
            color: "#FFFFFF",
            boxShadow: "0 8px 20px -6px rgba(255,90,0,0.55)",
          }}
        >
          {invitationToast}
        </div>
      )}

      {/* Profile quick sheet */}
      <ProfileQuickSheet
        profile={selected}
        onClose={() => setSelected(null)}
        onConnect={handleConnect}
      />

      {/* Shared NEX menu drawer + sign-in notice — same modals the
          GlobalFooter mounts on every other chassis surface. */}
      {menuOpen && (
        <NexMenuDrawer
          onClose={() => setMenuOpen(false)}
          onSignIn={() => {
            setMenuOpen(false);
            setSignInNotice(true);
          }}
        />
      )}
      {signInNotice && <SignInNotice onClose={() => setSignInNotice(false)} />}
    </div>
  );
}

