"use client";

// NEX Socials — ProfileQuickSheet.
//
// Rewritten 2027-01-02 per owner directive.
//
// Layout:
//   · Smaller, centred container — not a drawer. Caps at 320 × 560
//     so the floating-profile universe stays visible behind it.
//   · Tinted black panel with brand NEX orange rim and an animated
//     "running lights" perimeter gradient (matches the previous
//     side drawer treatment).
//
// Invitation flow:
//   · The profile's top TWO first-meeting places appear as radio
//     tiles with an emoji icon for each activity (coffee ☕,
//     walk 🌳, dinner 🍝, etc).
//   · An auto-typing placeholder types "Hey just noticed your
//     profile …" on a loop until the viewer taps the note field
//     and begins writing.
//   · An emoji quick-row lets the viewer insert common emojis
//     into the note.
//   · Textarea autoFocuses on open (keypad opens on mobile) and
//     uses font-size: 16px so iOS doesn't zoom on focus.
//
// Spam / phone-number guard (owner-sealed strict rule):
//   · Block any input that contains three or more consecutive
//     digits, OR that accumulates more than four digits total,
//     counting across rows and across separators (".", "-",
//     "(", ")", "+", whitespace). Covers phone numbers in any
//     plausible format, sequential digit spam, and numbers
//     split across lines to evade detection.
//   · Also blocks on paste via the same pattern.

import { useEffect, useMemo, useRef, useState } from "react";
import {
  XIcon as X,
  BadgeCheckIcon as BadgeCheck,
  BookmarkIcon as Bookmark,
  HeartIcon as Heart,
} from "./_icons";
import { ACTIVITY_LABEL } from "./_types";
import type { FirstMeetingActivity, SocialProfile } from "./_types";

export type InvitationPayload = {
  activity: FirstMeetingActivity;
  note:     string;
  // Local datetime-local value (YYYY-MM-DDTHH:MM) of the proposed
  // meeting. The recipient either accepts this exact slot or declines
  // — no free-form rescheduling in v1. Required: the Send button is
  // disabled until a place AND a datetime are chosen.
  when:     string;
};

// Emoji per meeting activity. Emoji rather than SVG keeps the visual
// language consistent with the user's ask ("icons or image icons")
// and works on every platform with zero asset cost.
const ACTIVITY_EMOJI: Record<FirstMeetingActivity, string> = {
  coffee:         "\u2615",       // ☕
  walk:           "\uD83C\uDF33", // 🌳
  restaurant:     "\uD83C\uDF7D\uFE0F", // 🍽️
  lunch:          "\uD83E\uDD57", // 🥗
  dinner:         "\uD83C\uDF5D", // 🍝
  drinks:         "\uD83C\uDF78", // 🍸
  cinema:         "\uD83C\uDFAC", // 🎬
  shopping:       "\uD83D\uDECD\uFE0F", // 🛍️
  spa:            "\uD83D\uDC86", // 💆
  dancing:        "\uD83D\uDC83", // 💃
  concert:        "\uD83C\uDFB5", // 🎵
  sports:         "\u26BD",       // ⚽
  gym:            "\uD83C\uDFCB\uFE0F", // 🏋️
  travel:         "\u2708\uFE0F", // ✈️
  networking:     "\uD83E\uDD1D", // 🤝
  office_meeting: "\uD83D\uDCBC", // 💼
};

// Floating-heart field. Five hearts staggered across the bottom,
// each with its own drift duration + delay so the cadence never
// feels mechanical. Opacity peaks low (~0.3) so the hearts read as
// atmosphere, not decoration. Palette alternates brand orange with
// a soft pink to avoid the stereotype-red dating-sim vibe.
const FLOATING_HEARTS: Array<{
  left:     string;
  size:     number;
  color:    string;
  duration: number;
  delay:    number;
  peak:     string;
}> = [
  { left: "12%", size: 12, color: "#FF8A2A", duration: 7.0,  delay: 0.0, peak: "0.28" },
  { left: "28%", size: 16, color: "#FFB28A", duration: 8.5,  delay: 1.8, peak: "0.34" },
  { left: "48%", size: 10, color: "#FF6B9D", duration: 6.0,  delay: 3.2, peak: "0.22" },
  { left: "68%", size: 14, color: "#FF8A2A", duration: 9.0,  delay: 0.9, peak: "0.30" },
  { left: "84%", size: 11, color: "#FFB28A", duration: 7.8,  delay: 4.4, peak: "0.26" },
];

// Auto-typed placeholder the textarea cycles through until the user
// starts typing. One short sentence in the brand voice; the trailing
// ellipsis ("…") teaches the viewer that *they* write the rest.
const PLACEHOLDER_FULL = "Hey \u2014 just noticed your profile \u2026";

/**
 * True if `raw` contains a plausible phone number or spam-digit
 * sequence. Rules (strict, owner-sealed):
 *   1. Three or more consecutive digits in the raw string.
 *   2. Three or more consecutive digits after stripping common
 *      separators (space, dash, dot, parens, plus) — catches
 *      "555 123" style and "1\n2\n3" cross-row splits.
 *   3. More than four digits in total, counted across the whole
 *      string (catches "1 hi 2 yo 3 ok 4 bye 5" style evasion).
 */
function containsPhonePattern(raw: string): boolean {
  if (/\d{3,}/.test(raw)) return true;
  const stripped = raw.replace(/[\s\-.()+]/g, "");
  if (/\d{3,}/.test(stripped)) return true;
  const digitCount = (raw.match(/\d/g) ?? []).length;
  if (digitCount > 4) return true;
  return false;
}

export function ProfileQuickSheet({
  profile,
  onClose,
  onConnect,
}: {
  profile:   SocialProfile | null;
  onClose:   () => void;
  onConnect: (p: SocialProfile, payload?: InvitationPayload) => void;
}) {
  const [selectedPlace, setSelectedPlace] =
    useState<FirstMeetingActivity | null>(null);
  const [when, setWhen] = useState<string>("");
  const [note, setNote] = useState("");
  const [spamWarn, setSpamWarn] = useState<string | null>(null);
  const [typedPlaceholder, setTypedPlaceholder] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Min attribute for the datetime picker — "now" in *local* time,
  // formatted as the browser-native datetime-local string. Prevents
  // users from proposing dates in the past.
  const minWhen = useMemo(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  }, []);

  // Reset draft whenever the parent swaps the profile so the next
  // viewer sees a clean sheet. autoFocus-on-reveal also fires here
  // so the mobile soft keypad opens — owner directive: "make sure
  // keypad active for all floating pages".
  useEffect(() => {
    if (profile) {
      setSelectedPlace(profile.first_meeting[0] ?? null);
      setWhen("");
      setNote("");
      setSpamWarn(null);
      // Focus after paint so the keypad opens reliably.
      const id = window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(id);
    }
  }, [profile?.id]);

  // Typewriter placeholder — loops until the viewer types anything.
  // Stops once `note` is non-empty so it doesn't visually compete
  // with real user text.
  useEffect(() => {
    if (!profile) return;
    if (note.length > 0) return;
    let i = 0;
    let holdAtEnd = 0;
    setTypedPlaceholder("");
    const id = window.setInterval(() => {
      if (i <= PLACEHOLDER_FULL.length) {
        setTypedPlaceholder(PLACEHOLDER_FULL.slice(0, i));
        i += 1;
        return;
      }
      holdAtEnd += 1;
      if (holdAtEnd > 14) {
        i = 0;
        holdAtEnd = 0;
      }
    }, 90);
    return () => window.clearInterval(id);
  }, [profile?.id, note.length === 0]);

  const places = useMemo(
    () => (profile ? profile.first_meeting.slice(0, 2) : []),
    [profile?.id],
  );

  if (!profile) return null;

  const canSend = selectedPlace !== null && when.length > 0;

  const handleSend = () => {
    if (!selectedPlace || !when) return;
    onConnect(profile, {
      activity: selectedPlace,
      note:     note.trim(),
      when,
    });
  };

  const handleNoteChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const next = e.target.value;
    if (containsPhonePattern(next)) {
      setSpamWarn("Phone numbers can\u2019t be added here.");
      // Do NOT update note — the offending keystroke is rejected.
      return;
    }
    setSpamWarn(null);
    setNote(next);
  };

  const handleNotePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData("text");
    const el = e.currentTarget;
    const projected =
      el.value.slice(0, el.selectionStart) +
      pasted +
      el.value.slice(el.selectionEnd);
    if (containsPhonePattern(projected)) {
      e.preventDefault();
      setSpamWarn("That paste looked like a phone number.");
    }
  };

  return (
    <>
      {/* Local component styles. Owner directive 2027-01-02: the
          running-lights rim + black card are gone — fields float
          directly on the darkened nightscape. Only the caret colour
          and the datetime input pseudo-element theming stay. */}
      <style
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{
          __html: `
.nex-social-caret { caret-color: #FF8A2A; }
/* datetime-local theming — the popup panel is a native browser widget
   that only respects color-scheme + accent-color, but the INPUT face
   itself we can style via webkit pseudo-elements so it reads as part
   of the NEX orange/black card. */
.nex-social-datetime {
  color-scheme: dark;
  accent-color: #FF8A2A;
}
.nex-social-datetime::-webkit-calendar-picker-indicator {
  filter: invert(62%) sepia(85%) saturate(1800%) hue-rotate(344deg) brightness(101%) contrast(101%);
  opacity: 1;
  cursor: pointer;
}
.nex-social-datetime::-webkit-datetime-edit            { color: #FFF8F0; padding: 0; }
.nex-social-datetime::-webkit-datetime-edit-fields-wrapper { color: #FFF8F0; }
.nex-social-datetime::-webkit-datetime-edit-text       { color: rgba(255,226,198,0.70); padding: 0 2px; }
.nex-social-datetime::-webkit-datetime-edit-month-field,
.nex-social-datetime::-webkit-datetime-edit-day-field,
.nex-social-datetime::-webkit-datetime-edit-year-field,
.nex-social-datetime::-webkit-datetime-edit-hour-field,
.nex-social-datetime::-webkit-datetime-edit-minute-field,
.nex-social-datetime::-webkit-datetime-edit-ampm-field { color: #FFFFFF; }
.nex-social-datetime::-webkit-datetime-edit-month-field:focus,
.nex-social-datetime::-webkit-datetime-edit-day-field:focus,
.nex-social-datetime::-webkit-datetime-edit-year-field:focus,
.nex-social-datetime::-webkit-datetime-edit-hour-field:focus,
.nex-social-datetime::-webkit-datetime-edit-minute-field:focus,
.nex-social-datetime::-webkit-datetime-edit-ampm-field:focus {
  background: rgba(255,138,42,0.30);
  color: #FFFFFF;
  outline: none;
  border-radius: 4px;
}

/* Floating hearts — spawn at the bottom edge, drift upward and fade
   out before reaching the invitation fields. Subtle brand-orange and
   soft-pink accents, low opacity. pointer-events-none on the layer
   so they never swallow taps. */
@keyframes nex-social-heart-drift {
  0%   { transform: translateY(0) scale(0.85); opacity: 0; }
  12%  { opacity: var(--nex-heart-peak, 0.32); }
  60%  { opacity: var(--nex-heart-peak, 0.32); }
  100% { transform: translateY(-260px) scale(1); opacity: 0; }
}
.nex-social-heart {
  animation-name: nex-social-heart-drift;
  animation-timing-function: ease-out;
  animation-iteration-count: infinite;
  will-change: transform, opacity;
}
`,
        }}
      />

      {/* Backdrop — tap-to-close. */}
      <div
        aria-hidden
        onClick={onClose}
        className="fixed inset-0 z-50 sm:absolute"
        style={{
          background: "rgba(2, 4, 12, 0.78)",
          backdropFilter: "blur(3px)",
        }}
      />

      {/* NEX Dating badge — top-left corner of the overlay. Mirrors
          the N-in-orange-square treatment from /socials home so the
          user still knows which NEX lane they're on while focused on
          a single profile. Owner directive 2027-01-02. */}
      <div
        className="fixed left-3 top-3 z-[70] flex items-center gap-2 sm:absolute"
        aria-label="NEX Dating"
      >
        <span
          className="grid h-8 w-8 place-items-center rounded-lg"
          style={{
            background:
              "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)",
            boxShadow: "0 6px 16px -6px rgba(255,90,0,0.70)",
          }}
        >
          <span className="text-[15px] font-black leading-none text-white">
            N
          </span>
        </span>
        <span
          className="text-[13px] font-black leading-tight tracking-tight"
          style={{ textShadow: "0 1px 4px rgba(0,0,0,0.75)" }}
        >
          <span style={{ color: "#FFFFFF" }}>NEX </span>
          <span style={{ color: "#FF8A2A" }}>Dating</span>
        </span>
      </div>

      {/* Floating hearts — subtle upward drift from the bottom band.
          Pure CSS (keyframes + staggered delays); pointer-events-none
          so taps always pass through to the backdrop. */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[55] h-[320px] overflow-hidden sm:absolute"
      >
        {FLOATING_HEARTS.map((h, i) => (
          <span
            key={i}
            className="nex-social-heart absolute bottom-0"
            style={{
              left: h.left,
              fontSize: h.size,
              color: h.color,
              animationDuration: `${h.duration}s`,
              animationDelay: `${h.delay}s`,
              ["--nex-heart-peak" as string]: h.peak,
              textShadow: "0 0 8px rgba(255,90,0,0.45)",
            }}
          >
            {"\u2764"}
          </span>
        ))}
      </div>

      {/* Close — pinned to the top-right corner of the overlay,
          OUTSIDE the centring wrapper so it always sits flush
          against the phone chassis edge regardless of header
          layout. Owner directive 2027-01-02. */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="fixed right-3 top-3 z-[70] grid h-9 w-9 place-items-center rounded-full sm:absolute"
        style={{
          background:
            "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)",
          border: "1px solid rgba(255,255,255,0.25)",
          color: "#FFFFFF",
          boxShadow:
            "0 8px 22px -6px rgba(255,90,0,0.75), 0 0 0 1px rgba(255,255,255,0.10) inset",
        }}
      >
        <X size={15} strokeWidth={2.5} />
      </button>

      {/* Centring wrapper — holds three stacked pieces:
          (1) floating profile header (outside the card),
          (2) Save Profile pill (spaced, separate),
          (3) black running-lights invitation card.
          Column layout keeps them visually distinct so the Save
          action never bumps against "Let's date" at the bottom. */}
      <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center p-4 sm:absolute">
        <div className="pointer-events-auto flex w-full max-w-[320px] flex-col items-center gap-2">

          {/* (1) Floating profile header. Large photo on the left,
              name + city/age + occupation stacked to the right —
              owner directive 2027-01-02. All OVER the nightscape,
              no card chrome. Close moved out of the header into the
              top-right corner of the overlay (see below). */}
          <div className="relative flex w-full items-center gap-3 px-3 pt-1">
            <span
              className="grid h-24 w-24 flex-shrink-0 place-items-center overflow-hidden rounded-full"
              style={{
                background: "#000",
                border: "3px solid rgba(255,138,42,0.85)",
                boxShadow:
                  "0 14px 36px -10px rgba(0,0,0,0.75), 0 0 22px -4px rgba(255,138,42,0.60)",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={profile.photo_url}
                alt=""
                className="h-full w-full object-cover"
              />
            </span>
            <div className="min-w-0 flex-1 pr-12 text-left">
              <div className="flex items-center gap-1.5">
                <span
                  className="truncate text-[18px] font-black leading-tight tracking-tight"
                  style={{
                    color: "#FFFFFF",
                    textShadow: "0 2px 8px rgba(0,0,0,0.75)",
                  }}
                >
                  {profile.first_name}
                </span>
                {profile.verified && (
                  <BadgeCheck
                    size={16}
                    strokeWidth={2.25}
                    style={{ color: "#FFB05A" }}
                    aria-label="Verified"
                  />
                )}
              </div>
              <div
                className="mt-0.5 truncate text-[12px] font-semibold"
                style={{
                  color: "rgba(255,255,255,0.92)",
                  textShadow: "0 1px 4px rgba(0,0,0,0.70)",
                }}
              >
                {profile.city}
                {profile.age ? ` · ${profile.age}` : ""}
              </div>
              {profile.occupation && (
                <div
                  className="mt-0.5 truncate text-[11.5px] font-semibold"
                  style={{
                    color: "rgba(255,226,198,0.90)",
                    textShadow: "0 1px 4px rgba(0,0,0,0.70)",
                  }}
                >
                  {profile.occupation}
                </div>
              )}
            </div>
          </div>

          {/* (2) Invitation fields — no card chrome, no running-
              lights border. Fields float directly on the darkened
              nightscape backdrop. Owner directive 2027-01-02. The
              dialog role moves to the centring column so the group
              is still announced as a single modal to screen readers. */}
          <section
            role="dialog"
            aria-modal
            aria-label={`${profile.first_name} — invitation`}
            className="no-scrollbar flex w-full flex-1 flex-col overflow-y-auto px-2 pb-2 pt-3"
            style={{
              maxHeight: "min(520px, calc(100% - 16px))",
            }}
          >
            <div>
              {/* Date-suggestion places — icons on the left. */}
              <div
                role="radiogroup"
                aria-label="Places I would like to be taken on first date"
              >
                <div
                  className="text-[12px] font-black leading-tight tracking-tight"
                  style={{
                    color: "#FFF8F0",
                    textShadow: "0 1px 4px rgba(0,0,0,0.75)",
                  }}
                >
                  Places I would like to be taken on first date
                </div>
                <div
                  className="mt-0.5 text-[9.5px] font-bold uppercase tracking-widest"
                  style={{
                    color: "#FF8A2A",
                    textShadow: "0 1px 4px rgba(0,0,0,0.75)",
                  }}
                >
                  Choose one to invite on date
                </div>
                {places.length === 0 ? (
                  <p
                    className="mt-2 text-[12px]"
                    style={{ color: "rgba(255,226,198,0.70)" }}
                  >
                    This profile hasn&rsquo;t proposed a venue yet.
                  </p>
                ) : (
                  <div className="mt-2 grid gap-3">
                    {places.map((a) => {
                      const active = selectedPlace === a;
                      return (
                        <button
                          key={a}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setSelectedPlace(a)}
                          className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-transform active:scale-[0.99]"
                          style={{
                            background: active
                              ? "linear-gradient(135deg, rgba(255,138,42,0.22) 0%, rgba(255,90,0,0.18) 100%)"
                              : "rgba(20,12,6,0.85)",
                            border: active
                              ? "1.5px solid #FF8A2A"
                              : "1px solid rgba(255,138,42,0.30)",
                            boxShadow: active
                              ? "0 6px 16px -8px rgba(255,138,42,0.60), inset 0 1px 0 rgba(255,255,255,0.05)"
                              : "inset 0 1px 0 rgba(255,255,255,0.04)",
                          }}
                        >
                          <span
                            aria-hidden
                            className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-xl text-[20px]"
                            style={{
                              background:
                                "linear-gradient(135deg, rgba(255,138,42,0.22) 0%, rgba(255,90,0,0.10) 100%)",
                              border: "1px solid rgba(255,138,42,0.45)",
                            }}
                          >
                            {ACTIVITY_EMOJI[a]}
                          </span>
                          <span
                            className="flex-1 text-[14px] font-black"
                            style={{ color: "#FFFFFF" }}
                          >
                            {ACTIVITY_LABEL[a]}
                          </span>
                          <span
                            aria-hidden
                            className="grid h-4 w-4 place-items-center rounded-full"
                            style={{
                              border: active
                                ? "5px solid #FF8A2A"
                                : "2px solid rgba(255,138,42,0.45)",
                              background: "#0B0604",
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* When — date + time of the proposed meeting. Only
                  revealed once a place is picked so the flow reads
                  left-to-right: place → time → note → send. The native
                  datetime-local input gives us a real platform picker
                  on mobile (wheel on iOS, calendar on Android) with
                  zero extra dependency. */}
              {selectedPlace !== null && (
                <div className="mt-3">
                  <label
                    htmlFor="nex-social-when"
                    className="text-[9.5px] font-bold uppercase tracking-widest"
                    style={{
                      color: "#FF8A2A",
                      textShadow: "0 1px 4px rgba(0,0,0,0.75)",
                    }}
                  >
                    Date &amp; time
                  </label>
                  <input
                    id="nex-social-when"
                    type="datetime-local"
                    value={when}
                    min={minWhen}
                    onChange={(e) => setWhen(e.target.value)}
                    className="nex-social-caret nex-social-datetime mt-1.5 block w-full rounded-2xl px-3 py-2.5 outline-none focus:border-[#FF8A2A]"
                    style={{
                      // Flat black to match the note textarea — owner
                      // directive 2027-01-02: every input field stays
                      // the same black card tone; orange is only the
                      // rim / CTA accent, never the field fill.
                      background: "rgba(20,12,6,0.90)",
                      color: "#FFF8F0",
                      border: "1px solid rgba(255,138,42,0.30)",
                      boxShadow: "inset 0 1px 0 rgba(255,138,42,0.08)",
                      // 16px keeps iOS Safari from zooming on focus.
                      fontSize: 16,
                      fontWeight: 600,
                      colorScheme: "dark",
                    }}
                  />
                </div>
              )}

              {/* Optional note — auto-typing placeholder + emoji row. */}
              <div className="mt-3">
                <label
                  className="text-[9.5px] font-bold uppercase tracking-widest"
                  style={{
                    color: "#FF8A2A",
                    textShadow: "0 1px 4px rgba(0,0,0,0.75)",
                  }}
                  htmlFor="nex-social-note"
                >
                  Add a note{" "}
                  <span style={{ color: "rgba(255,226,198,0.55)" }}>
                    (optional)
                  </span>
                </label>
                <textarea
                  id="nex-social-note"
                  ref={textareaRef}
                  value={note}
                  onChange={handleNoteChange}
                  onPaste={handleNotePaste}
                  maxLength={240}
                  rows={5}
                  inputMode="text"
                  autoCapitalize="sentences"
                  autoComplete="off"
                  spellCheck
                  placeholder={typedPlaceholder || PLACEHOLDER_FULL}
                  className="nex-social-caret mt-1.5 block w-full resize-none rounded-2xl px-3 py-2 leading-snug outline-none placeholder:text-[rgba(255,226,198,0.42)] focus:border-[#FF8A2A]"
                  style={{
                    background: "rgba(20,12,6,0.90)",
                    color: "#FFF8F0",
                    border: "1px solid rgba(255,138,42,0.30)",
                    boxShadow: "inset 0 1px 0 rgba(255,138,42,0.08)",
                    // 16px keeps iOS Safari from auto-zooming on focus.
                    fontSize: 16,
                  }}
                />
                {/* Spam warning (phone-number guard) */}
                {spamWarn && (
                  <div
                    role="alert"
                    className="mt-1.5 rounded-xl px-2.5 py-1.5 text-[10.5px] font-semibold"
                    style={{
                      background: "rgba(220,38,38,0.14)",
                      color: "#FCA5A5",
                      border: "1px solid rgba(220,38,38,0.40)",
                    }}
                  >
                    {spamWarn}
                  </div>
                )}
                <div
                  className="mt-1 text-right text-[10px]"
                  style={{ color: "rgba(255,226,198,0.55)" }}
                >
                  {note.length}/240
                </div>
              </div>
            </div>

            {/* Primary CTA — floating directly on the backdrop. */}
            <div className="mt-3 px-2">
              <button
                type="button"
                onClick={handleSend}
                disabled={!canSend}
                className="flex w-full items-center justify-center gap-2 rounded-full py-3 text-[14px] font-black transition-transform active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                style={{
                  background:
                    "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)",
                  color: "#FFFFFF",
                  boxShadow:
                    "0 14px 30px -10px rgba(255,90,0,0.70), 0 0 0 1px rgba(255,255,255,0.10) inset",
                }}
              >
                <Heart size={15} strokeWidth={2.5} fill="#FFFFFF" />
                Let&rsquo;s date
              </button>
            </div>
          </section>

        </div>
      </div>

      {/* Footer band — pinned to the bottom edges of the overlay,
          OUTSIDE the centring wrapper. Owner directive 2027-01-02:
          km-away and Save profile live at the screen bottom, hard
          against left + right edges. pointer-events-auto only on
          the children so the rest of the band still passes through
          taps to the backdrop (tap-to-close). */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex items-center justify-between px-4 pb-4 sm:absolute">
        {profile.distance_km != null ? (
          <span
            className="pointer-events-auto text-[12px] font-bold"
            style={{
              color: "#FF8A2A",
              textShadow: "0 1px 4px rgba(0,0,0,0.75)",
            }}
          >
            · {profile.distance_km} km away
          </span>
        ) : (
          <span aria-hidden />
        )}
        <button
          type="button"
          className="pointer-events-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-black"
          style={{
            background:
              "linear-gradient(135deg, #FF8A2A 0%, #FF5A00 100%)",
            color: "#FFFFFF",
            border: "1px solid rgba(255,255,255,0.25)",
            boxShadow:
              "0 10px 24px -8px rgba(255,90,0,0.70), 0 0 0 1px rgba(255,255,255,0.10) inset",
          }}
        >
          <Bookmark size={12} strokeWidth={2.5} />
          Save profile
        </button>
      </div>
    </>
  );
}
