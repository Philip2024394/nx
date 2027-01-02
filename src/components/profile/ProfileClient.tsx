"use client";

// My Profile client — 3 tabs with independent avatars.
// Owner-sealed spec: project_nex_profile_social_architecture_2027-01-02.
//
// v1 persistence: localStorage `nex-profile-v1`. No backend wiring.

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  UsersIcon,
  HeartIcon,
  BriefcaseIcon,
  RadioIcon,
  CheckCircle2Icon,
  EyeIcon,
  ChevronRightIcon,
} from "@/components/socials/_icons";

// ═══════════════════════════════════════════════════════════════════
// Types + canonical activity lists (sealed doctrine)
// ═══════════════════════════════════════════════════════════════════

type IntentKey = "live" | "business" | "dating" | "friends";

type MeetingPref = "public" | "online" | "either";
type Availability = "open" | "ask_first" | "not_available";

type IntentState = {
  enabled: boolean;
  visible: boolean;
  activities: string[];
  meeting: MeetingPref;
  availability: Availability;
  // Dating-only: transient "I'm free tonight for a date" flag. When
  // true the discovery surface surfaces this profile with a "Free
  // tonight" badge and lets other users send a text-suggestion
  // invitation that waits for accept.
  freeTonight?: boolean;
};

type ProfileState = {
  profile: {
    avatar: string | null;
    name: string;
    about: string;
    autoLiveFeed: boolean;
    autoCreatorFeed: boolean;
  };
  shop: {
    avatar: string | null;
  };
  socials: Record<IntentKey, IntentState>;
};

const STORAGE_KEY = "nex-profile-v1";

const ACTIVITIES: Record<IntentKey, string[]> = {
  dating: [
    "Coffee date",
    "Restaurant dinner",
    "Mall shopping",
    "Jewellery shopping",
    "Cinema",
    "Beach walk",
    "Dinner and drinks",
    "Outdoor activities",
    "Travel and exploring",
    "Gym or fitness",
    "Other",
  ],
  friends: [
    "Coffee and conversation",
    "Gym partner",
    "Shopping",
    "Hiking",
    "Cinema",
    "Gaming",
    "Restaurants",
    "Travel",
    "Sports",
    "Networking events",
    "Other",
  ],
  // Business — owner-directed simplification 2027-01-02. The Business
  // intent is a lightweight "let's meet" channel, not a full CRM. The
  // user picks which of these four kinds of meeting they're open to;
  // the discovery surface turns that into a one-tap invitation popup.
  business: [
    "Coffee",
    "Bite to eat",
    "Office visit",
    "Chat on NEX",
  ],
  live: [
    "Going live",
    "Watching live streams",
    "Music and entertainment",
    "Gaming",
    "Business presentations",
    "Events",
    "Community discussions",
  ],
};

// Image-icon (emoji) per activity — shown in the dropdown alongside the
// label so the selection reads visually rather than as a wall of text.
// Keyed by intent → activity label. Missing labels fall back to a bullet.
const ACTIVITY_ICONS: Record<IntentKey, Record<string, string>> = {
  dating: {
    "Coffee date": "☕",
    "Restaurant dinner": "🍽️",
    "Mall shopping": "🛍️",
    "Jewellery shopping": "💍",
    "Cinema": "🎬",
    "Beach walk": "🏖️",
    "Dinner and drinks": "🍷",
    "Outdoor activities": "🌳",
    "Travel and exploring": "✈️",
    "Gym or fitness": "💪",
    "Other": "✨",
  },
  friends: {
    "Coffee and conversation": "☕",
    "Gym partner": "💪",
    "Shopping": "🛍️",
    "Hiking": "🥾",
    "Cinema": "🎬",
    "Gaming": "🎮",
    "Restaurants": "🍽️",
    "Travel": "✈️",
    "Sports": "⚽",
    "Networking events": "🤝",
    "Other": "✨",
  },
  business: {
    "Coffee": "☕",
    "Bite to eat": "🍔",
    "Office visit": "🏢",
    "Chat on NEX": "💬",
  },
  live: {
    "Going live": "🔴",
    "Watching live streams": "📺",
    "Music and entertainment": "🎵",
    "Gaming": "🎮",
    "Business presentations": "📊",
    "Events": "🎉",
    "Community discussions": "💬",
  },
};

const INTENT_META: Record<
  IntentKey,
  { label: string; tagline: string; icon: React.ReactNode; color: string }
> = {
  live: {
    label: "Live",
    tagline: "Broadcast and discover live activity.",
    icon: <RadioIcon size={18} strokeWidth={2.25} />,
    color: "#FF3D5E",
  },
  business: {
    label: "Business",
    tagline: "Networking and business connections.",
    icon: <BriefcaseIcon size={18} strokeWidth={2.25} />,
    color: "#3B82F6",
  },
  dating: {
    label: "Dating",
    tagline: "Meet people and arrange dates.",
    icon: <HeartIcon size={18} strokeWidth={2.25} />,
    color: "#FF8A2A",
  },
  friends: {
    label: "Friends",
    tagline: "Meet people with shared interests.",
    icon: <UsersIcon size={18} strokeWidth={2.25} />,
    color: "#34D399",
  },
};

const DEFAULT_INTENT_STATE: IntentState = {
  enabled: false,
  visible: true,
  activities: [],
  meeting: "public",
  availability: "open",
  freeTonight: false,
};

const DEFAULT_STATE: ProfileState = {
  profile: {
    avatar: null,
    name: "",
    about: "",
    autoLiveFeed: false,
    autoCreatorFeed: false,
  },
  shop: { avatar: null },
  socials: {
    live: { ...DEFAULT_INTENT_STATE },
    business: { ...DEFAULT_INTENT_STATE },
    dating: { ...DEFAULT_INTENT_STATE },
    friends: { ...DEFAULT_INTENT_STATE },
  },
};

// ═══════════════════════════════════════════════════════════════════
// Persistence helpers
// ═══════════════════════════════════════════════════════════════════

function loadState(): ProfileState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as ProfileState;
    return { ...DEFAULT_STATE, ...parsed };
  } catch {
    return DEFAULT_STATE;
  }
}

function saveState(s: ProfileState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* ignore quota */
  }
}

// ═══════════════════════════════════════════════════════════════════
// Component
// ═══════════════════════════════════════════════════════════════════

type Tab = "profile" | "socials" | "shop";

export default function ProfileClient() {
  const [tab, setTab] = useState<Tab>("profile");
  const [state, setState] = useState<ProfileState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setState(loadState());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveState(state);
  }, [state, hydrated]);

  // Mirror the socials slice to the server sidecar so the discovery →
  // connect flow can read this user's per-intent enabled/meeting
  // preferences server-side. Debounced to coalesce rapid edits.
  // Owner workstream project_nx_socials_connection_chat_workstream.
  useEffect(() => {
    if (!hydrated) return;
    const handle = setTimeout(() => {
      const body = JSON.stringify({
        live: state.socials.live,
        business: state.socials.business,
        dating: state.socials.dating,
        friends: state.socials.friends,
      });
      fetch("/api/profile/social-preferences", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body,
        credentials: "same-origin",
      }).catch(() => {
        /* offline or session missing — localStorage remains source of truth */
      });
    }, 350);
    return () => clearTimeout(handle);
  }, [state.socials, hydrated]);

  return (
    <div
      className="relative flex min-h-screen flex-col overflow-hidden text-white sm:min-h-full"
      style={{ backgroundColor: "#060A18" }}
    >
      {/* Ambient background */}
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at top, rgba(255,138,42,0.18) 0%, rgba(4,8,22,0.85) 45%, rgba(4,8,22,1) 90%)",
        }}
      />

      <div className="relative z-10 flex flex-1 flex-col">
        {/* Top bar — matches Socials landing chrome */}
        <header className="flex items-center gap-3 px-4 pt-3 sm:pt-11">
          <div
            className="grid h-10 w-10 place-items-center rounded-2xl"
            style={{
              background: "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)",
              boxShadow: "0 8px 20px -6px rgba(255,90,0,0.6)",
            }}
          >
            <span className="text-[18px] font-black leading-none text-white">
              N
            </span>
          </div>
          <div className="flex-1">
            <div className="text-[16px] font-black leading-tight text-white">
              My Profile
            </div>
            <div
              className="text-[9.5px] leading-tight"
              style={{ color: "rgba(255,255,255,0.75)" }}
            >
              one identity · three presences
            </div>
          </div>
        </header>

        {/* Three-tab switcher */}
        <nav className="mt-3 px-3">
          <div
            className="grid grid-cols-3 gap-1 rounded-full p-1"
            style={{
              background: "rgba(10,14,32,0.72)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            {(["profile", "socials", "shop"] as Tab[]).map((t) => {
              const active = t === tab;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className="rounded-full py-2 text-[12px] font-black capitalize transition-colors"
                  style={{
                    background: active
                      ? "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)"
                      : "transparent",
                    color: active ? "#FFFFFF" : "rgba(255,255,255,0.75)",
                    boxShadow: active
                      ? "0 8px 18px -8px rgba(255,90,0,0.6)"
                      : "none",
                  }}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Tab content */}
        <div className="flex-1 px-4 pb-6 pt-4">
          {tab === "profile" && (
            <ProfileTab state={state} setState={setState} />
          )}
          {tab === "socials" && (
            <SocialsTab state={state} setState={setState} />
          )}
          {tab === "shop" && <ShopTab state={state} setState={setState} />}
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// Shared primitives
// ═══════════════════════════════════════════════════════════════════

function AvatarUploader({
  value,
  onChange,
  label,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  label: string;
}) {
  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") onChange(reader.result);
    };
    reader.readAsDataURL(file);
  }

  return (
    <label
      className="mx-auto flex h-24 w-24 cursor-pointer items-center justify-center overflow-hidden rounded-full"
      style={{
        background: value
          ? `center/cover no-repeat url('${value}')`
          : "rgba(20,26,48,0.85)",
        border: "2px solid rgba(255,138,42,0.6)",
        boxShadow: "0 8px 22px -10px rgba(255,138,42,0.6)",
      }}
      aria-label={label}
    >
      {!value && (
        <span
          className="text-[10px] font-black uppercase tracking-widest"
          style={{ color: "rgba(255,255,255,0.75)" }}
        >
          Add photo
        </span>
      )}
      <input
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFile}
      />
    </label>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="relative inline-block h-6 w-11 rounded-full transition-colors"
      style={{
        background: checked
          ? "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)"
          : "rgba(255,255,255,0.14)",
      }}
    >
      <span
        className="absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all"
        style={{
          left: checked ? "calc(100% - 22px)" : "2px",
          boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
        }}
      />
    </button>
  );
}

// ═══════════════════════════════════════════════════════════════════
// Profile tab — main identity + auto feed setups
// ═══════════════════════════════════════════════════════════════════

function ProfileTab({
  state,
  setState,
}: {
  state: ProfileState;
  setState: React.Dispatch<React.SetStateAction<ProfileState>>;
}) {
  const p = state.profile;
  const update = (patch: Partial<ProfileState["profile"]>) =>
    setState((s) => ({ ...s, profile: { ...s.profile, ...patch } }));

  return (
    <div className="space-y-4">
      <AvatarUploader
        value={p.avatar}
        onChange={(v) => update({ avatar: v })}
        label="Your profile photo"
      />

      <Field label="Display name">
        <input
          value={p.name}
          onChange={(e) => update({ name: e.target.value })}
          placeholder="How should people see you?"
          className="w-full rounded-xl px-3 py-2.5 text-[13px] outline-none"
          style={{
            background: "rgba(10,14,32,0.72)",
            border: "1px solid rgba(255,255,255,0.12)",
            color: "#FFFFFF",
          }}
        />
      </Field>

      <Field label="About me">
        <textarea
          value={p.about}
          onChange={(e) => update({ about: e.target.value })}
          rows={3}
          placeholder="A short line people will see on your card."
          className="w-full resize-none rounded-xl px-3 py-2.5 text-[13px] outline-none"
          style={{
            background: "rgba(10,14,32,0.72)",
            border: "1px solid rgba(255,255,255,0.12)",
            color: "#FFFFFF",
          }}
        />
      </Field>

      <SectionHead>Auto set-up</SectionHead>

      <SettingsRow
        label="Live feed"
        tagline="Show me in the Live feed when I go live."
        right={
          <Toggle
            checked={p.autoLiveFeed}
            onChange={(v) => update({ autoLiveFeed: v })}
            label="Auto Live feed"
          />
        }
      />
      <SettingsRow
        label="Creator feed"
        tagline="Promote my posts in the Creator feed."
        right={
          <Toggle
            checked={p.autoCreatorFeed}
            onChange={(v) => update({ autoCreatorFeed: v })}
            label="Auto Creator feed"
          />
        }
      />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// Activity dropdown — click to expand a panel of icon+label rows,
// multi-select. Shows selected-count when closed, chevron rotates open.
// Icon column reads the canonical ACTIVITY_ICONS map per intent.
// ═══════════════════════════════════════════════════════════════════

function ActivityDropdown({
  intentKey,
  selected,
  onChange,
}: {
  intentKey: IntentKey;
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const list = ACTIVITIES[intentKey];
  const icons = ACTIVITY_ICONS[intentKey];
  const count = selected.length;
  return (
    <div>
      <div className="mb-1.5 text-[12px] font-bold text-white">
        What would you enjoy doing?
      </div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left"
        style={{
          background: "rgba(10,14,32,0.72)",
          border: "1px solid rgba(255,255,255,0.12)",
          color: "rgba(255,255,255,0.92)",
        }}
      >
        <span className="text-[11.5px] font-bold">
          {count === 0
            ? "Choose activities"
            : `${count} selected`}
        </span>
        <span
          aria-hidden
          className="transition-transform"
          style={{ transform: open ? "rotate(90deg)" : "rotate(0deg)" }}
        >
          <ChevronRightIcon size={14} strokeWidth={2.5} />
        </span>
      </button>

      {open && (
        <div
          className="mt-1.5 max-h-[220px] space-y-0.5 overflow-y-auto rounded-xl p-1"
          style={{
            background: "rgba(10,14,32,0.72)",
            border: "1px solid rgba(255,255,255,0.12)",
          }}
          role="listbox"
          aria-multiselectable
        >
          {list.map((act) => {
            const on = selected.includes(act);
            return (
              <button
                key={act}
                type="button"
                role="option"
                aria-selected={on}
                onClick={() => {
                  onChange(
                    on
                      ? selected.filter((a) => a !== act)
                      : [...selected, act],
                  );
                  // Close the dropdown on any selection so the user
                  // can continue to the next section without the
                  // panel covering meeting/availability controls.
                  // To add more, tap the dropdown again.
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left"
                style={{
                  background: on
                    ? "linear-gradient(135deg, rgba(255,138,42,0.22) 0%, rgba(255,90,0,0.22) 100%)"
                    : "transparent",
                  border: on
                    ? "1px solid rgba(255,138,42,0.45)"
                    : "1px solid transparent",
                }}
              >
                <span
                  aria-hidden
                  className="grid h-6 w-6 flex-shrink-0 place-items-center rounded-md text-[15px] leading-none"
                  style={{
                    background: "rgba(255,255,255,0.06)",
                  }}
                >
                  {icons[act] ?? "•"}
                </span>
                <span className="flex-1 text-[11.5px] font-semibold text-white">
                  {act}
                </span>
                {on && (
                  <span
                    aria-hidden
                    className="text-[12px] font-black"
                    style={{ color: "#FF8A2A" }}
                  >
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {count > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {selected.map((act) => (
            <span
              key={act}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
              style={{
                background: "rgba(255,138,42,0.18)",
                color: "#FFD1A8",
                border: "1px solid rgba(255,138,42,0.4)",
              }}
            >
              <span aria-hidden>{icons[act] ?? ""}</span>
              {act}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// Socials tab — 4 intent cards with full Social Preferences
// ═══════════════════════════════════════════════════════════════════

function SocialsTab({
  state,
  setState,
}: {
  state: ProfileState;
  setState: React.Dispatch<React.SetStateAction<ProfileState>>;
}) {
  const updateIntent = (k: IntentKey, patch: Partial<IntentState>) =>
    setState((s) => ({
      ...s,
      socials: { ...s.socials, [k]: { ...s.socials[k], ...patch } },
    }));

  // Single-open accordion. Only one intent's detail panel is expanded
  // at a time — owner-directed 2027-01-02 so the page stays focused
  // on the section the user is currently editing.
  const [openIntent, setOpenIntent] = useState<IntentKey | null>(null);

  return (
    <div className="space-y-3">
      <p
        className="text-[11px] leading-snug"
        style={{ color: "rgba(255,255,255,0.78)" }}
      >
        Choose which parts of NEX you want to participate in. You can enable
        more than one — but only one detail panel is open at a time so the
        page stays focused on the section you're editing.
      </p>

      {(Object.keys(INTENT_META) as IntentKey[]).map((k) => (
        <IntentCard
          key={k}
          intentKey={k}
          value={state.socials[k]}
          expanded={openIntent === k}
          onChange={(patch) => {
            updateIntent(k, patch);
            // Auto-expand on enable; collapse-if-this-was-open on
            // disable. Single-open accordion — ensures Dating's
            // panel doesn't sit open at the same time as Business.
            if ("enabled" in patch) {
              if (patch.enabled) setOpenIntent(k);
              else if (openIntent === k) setOpenIntent(null);
            }
          }}
          onToggleExpand={() =>
            setOpenIntent((prev) => (prev === k ? null : k))
          }
        />
      ))}
    </div>
  );
}

function IntentCard({
  intentKey,
  value,
  expanded,
  onChange,
  onToggleExpand,
}: {
  intentKey: IntentKey;
  value: IntentState;
  expanded: boolean;
  onChange: (patch: Partial<IntentState>) => void;
  onToggleExpand: () => void;
}) {
  const meta = INTENT_META[intentKey];
  return (
    <div
      className="rounded-2xl p-3"
      style={{
        background:
          "linear-gradient(180deg, rgba(20,26,48,0.82) 0%, rgba(8,12,28,0.90) 100%)",
        border: `1px solid ${value.enabled ? "rgba(255,138,42,0.55)" : "rgba(255,255,255,0.10)"}`,
        boxShadow: value.enabled
          ? "0 10px 26px -14px rgba(255,138,42,0.5)"
          : "none",
      }}
    >
      {/* Header row — icon + label + enable toggle.
          When the intent is enabled, the icon/label area becomes a
          clickable button that toggles this card's detail panel.
          Single-open accordion — opening one collapses the others. */}
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={value.enabled ? onToggleExpand : undefined}
          disabled={!value.enabled}
          aria-expanded={expanded}
          aria-label={`${meta.label} ${expanded ? "collapse" : "expand"}`}
          className="flex flex-1 items-start gap-3 text-left"
          style={{ cursor: value.enabled ? "pointer" : "default" }}
        >
          <span
            aria-hidden
            className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full"
            style={{
              background: meta.color,
              color: "#FFFFFF",
              boxShadow: "0 6px 14px -4px rgba(0,0,0,0.55)",
            }}
          >
            {meta.icon}
          </span>
          <div className="flex-1">
            <div className="text-[14px] font-black tracking-tight text-white">
              {meta.label}
            </div>
            <div
              className="text-[10.5px] leading-snug"
              style={{ color: "rgba(255,255,255,0.72)" }}
            >
              {meta.tagline}
            </div>
          </div>
          {value.enabled && (
            <span
              aria-hidden
              className="mt-1 transition-transform"
              style={{
                transform: expanded ? "rotate(90deg)" : "rotate(0deg)",
                color: "rgba(255,255,255,0.65)",
              }}
            >
              <ChevronRightIcon size={14} strokeWidth={2.5} />
            </span>
          )}
        </button>
        <Toggle
          checked={value.enabled}
          onChange={(v) => onChange({ enabled: v })}
          label={`${meta.label} enabled`}
        />
      </div>

      {value.enabled && expanded && (
        <div className="mt-3 space-y-3 border-t pt-3"
             style={{ borderColor: "rgba(255,255,255,0.08)" }}>
          {/* Visibility — suppressed for Business (owner-simplified
              2027-01-02: the Business intent is a light "let's meet"
              channel, no discovery visibility gate). */}
          {intentKey !== "business" && (
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[12px] font-bold text-white">Visible in discovery</div>
                <div
                  className="text-[10px] leading-snug"
                  style={{ color: "rgba(255,255,255,0.65)" }}
                >
                  When off, others won't see you here even while enabled.
                </div>
              </div>
              <Toggle
                checked={value.visible}
                onChange={(v) => onChange({ visible: v })}
                label={`${meta.label} visibility`}
              />
            </div>
          )}

          {/* Activity dropdown — image-icon per option */}
          <ActivityDropdown
            intentKey={intentKey}
            selected={value.activities}
            onChange={(next) => onChange({ activities: next })}
          />

          {/* Business helper — the meeting kinds above are what the
              discovery popup offers when someone taps this profile. */}
          {intentKey === "business" && (
            <div
              className="rounded-lg px-3 py-2 text-[10.5px] leading-snug"
              style={{
                background: "rgba(59,130,246,0.10)",
                border: "1px solid rgba(59,130,246,0.25)",
                color: "rgba(255,255,255,0.80)",
              }}
            >
              People who tap your Business profile get a popup: “Could
              we meet to discuss business?” with the options above as
              one-tap buttons, plus a short message field.
            </div>
          )}

          {/* Dating-only: "Free tonight for date" toggle. When on,
              the discovery surface badges this profile "Free tonight"
              and other users can send a text-suggestion invitation
              that waits for accept. */}
          {intentKey === "dating" && (
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[12px] font-bold text-white">Free tonight for a date</div>
                <div
                  className="text-[10px] leading-snug"
                  style={{ color: "rgba(255,255,255,0.65)" }}
                >
                  Others can suggest something in words and wait for your accept.
                </div>
              </div>
              <Toggle
                checked={Boolean(value.freeTonight)}
                onChange={(v) => onChange({ freeTonight: v })}
                label="Free tonight for date"
              />
            </div>
          )}

          {/* Meeting preference — not asked for Business. */}
          {intentKey !== "business" && (
          <div>
            <div className="mb-1.5 text-[12px] font-bold text-white">
              How would you prefer to meet?
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { k: "public", label: "Public place" },
                  // "Chat first" — owner-directed rename 2027-01-02.
                  // When this is the user's preference, the discovery
                  // surface opens a chat between the two users on
                  // connect and seeds it with a random opener from
                  // `@/lib/socials/chatOpeners` (tone-tuned per
                  // intent: dating relaxed, friends casual, business
                  // focused). The underlying state key stays "online"
                  // so existing stored preferences don't invalidate.
                  { k: "online", label: "Chat first" },
                  { k: "either", label: "Either" },
                ] as const
              ).map((opt) => {
                const on = value.meeting === opt.k;
                return (
                  <button
                    key={opt.k}
                    type="button"
                    onClick={() => onChange({ meeting: opt.k })}
                    className="rounded-lg px-2 py-2 text-[10.5px] font-bold"
                    style={{
                      background: on
                        ? "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)"
                        : "rgba(10,14,32,0.72)",
                      color: on ? "#FFFFFF" : "rgba(255,255,255,0.85)",
                      border: on
                        ? "1px solid rgba(255,138,42,0.5)"
                        : "1px solid rgba(255,255,255,0.12)",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
          )}

          {/* Invitation availability — not asked for Business. */}
          {intentKey !== "business" && (
          <div>
            <div className="mb-1.5 text-[12px] font-bold text-white">
              Invitation availability
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {(
                [
                  { k: "open", label: "Open to invitations" },
                  { k: "ask_first", label: "Interested, but ask first" },
                  { k: "not_available", label: "Not currently available" },
                ] as const
              ).map((opt) => {
                const on = value.availability === opt.k;
                return (
                  <button
                    key={opt.k}
                    type="button"
                    onClick={() => onChange({ availability: opt.k })}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-[11px] font-bold"
                    style={{
                      background: on
                        ? "linear-gradient(135deg, rgba(255,138,42,0.22) 0%, rgba(255,90,0,0.22) 100%)"
                        : "rgba(10,14,32,0.72)",
                      color: on ? "#FFFFFF" : "rgba(255,255,255,0.85)",
                      border: on
                        ? "1px solid rgba(255,138,42,0.55)"
                        : "1px solid rgba(255,255,255,0.12)",
                    }}
                  >
                    <span style={{ color: on ? "#FF8A2A" : "rgba(255,255,255,0.4)" }}>
                      <CheckCircle2Icon size={14} strokeWidth={2.25} fill={on ? "rgba(255,138,42,0.18)" : "none"} />
                    </span>
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
          )}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// Shop tab — avatar + link to existing shop surface
// ═══════════════════════════════════════════════════════════════════

function ShopTab({
  state,
  setState,
}: {
  state: ProfileState;
  setState: React.Dispatch<React.SetStateAction<ProfileState>>;
}) {
  return (
    <div className="space-y-4">
      <AvatarUploader
        value={state.shop.avatar}
        onChange={(v) =>
          setState((s) => ({ ...s, shop: { ...s.shop, avatar: v } }))
        }
        label="Your shop photo"
      />

      <p
        className="text-center text-[12px] leading-snug"
        style={{ color: "rgba(255,255,255,0.80)" }}
      >
        Your shop presence on NEX. Products, pricing and shop settings live
        in the Shop workspace.
      </p>

      <Link
        href="/me/shop"
        className="flex w-full items-center justify-between rounded-2xl px-4 py-3 text-[13px] font-black"
        style={{
          background: "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)",
          color: "#FFFFFF",
          boxShadow: "0 12px 26px -12px rgba(255,90,0,0.6)",
        }}
      >
        <span>Open Shop workspace</span>
        <ChevronRightIcon size={18} strokeWidth={2.5} />
      </Link>
      <Link
        href="/shop"
        className="flex w-full items-center justify-between rounded-2xl px-4 py-3 text-[12px] font-bold"
        style={{
          background: "rgba(10,14,32,0.72)",
          color: "#FFFFFF",
          border: "1px solid rgba(255,255,255,0.12)",
        }}
      >
        <span>
          <EyeIcon size={14} strokeWidth={2.25} />{" "}
          <span className="align-middle">View public shop</span>
        </span>
        <ChevronRightIcon size={18} strokeWidth={2.25} />
      </Link>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// Small layout primitives
// ═══════════════════════════════════════════════════════════════════

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span
        className="mb-1 block text-[11px] font-bold uppercase tracking-widest"
        style={{ color: "rgba(255,255,255,0.72)" }}
      >
        {label}
      </span>
      {children}
    </label>
  );
}

function SectionHead({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="mt-2 text-[10px] font-black uppercase tracking-widest"
      style={{ color: "rgba(255,255,255,0.5)" }}
    >
      {children}
    </div>
  );
}

function SettingsRow({
  label,
  tagline,
  right,
}: {
  label: string;
  tagline: string;
  right: React.ReactNode;
}) {
  return (
    <div
      className="flex items-center justify-between gap-3 rounded-2xl px-3 py-2.5"
      style={{
        background: "rgba(10,14,32,0.72)",
        border: "1px solid rgba(255,255,255,0.08)",
      }}
    >
      <div className="min-w-0">
        <div className="text-[12.5px] font-bold text-white">{label}</div>
        <div
          className="text-[10.5px] leading-snug"
          style={{ color: "rgba(255,255,255,0.70)" }}
        >
          {tagline}
        </div>
      </div>
      {right}
    </div>
  );
}
