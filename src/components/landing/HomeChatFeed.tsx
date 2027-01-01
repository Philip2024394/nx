'use client';

/**
 * HomeChatFeed — the always-on NEX home-screen chat ticker.
 *
 * Owner directive 2026-12-31 (iteration): turn the home screen from a
 * static launcher into a live cockpit. A thin vertical marquee of the
 * viewer's most-recent contact messages drifts gently upward under
 * the four category tiles. The viewer can:
 *
 *   • Tap a row       → opens the full chat (marks as seen)
 *   • Long-press (~700ms) → activates reply mode on the parent
 *     MobileSplash, which hoists an orange "Replying to {name} ×"
 *     chip above the composer and focuses the input. Sending from
 *     the composer does NOT mark the message as seen — owner
 *     directive: "remains as delivered but not seen unless reply or
 *     opens the chat" — intentional: it's a soft reply, the
 *     relationship stays "they haven't fully read it yet."
 *   • Touch anywhere in the feed → marquee pauses for 5 seconds
 *     of idle, then resumes drifting (owner: "user touch they have
 *     the control of the feed unless 5 seconds pass and it auto
 *     moves again").
 *   • Marquee loops — reaches the oldest row then restarts from the
 *     most recent (owner: "messages when all displayed will start
 *     again to show the most recent").
 *
 * Previews rule (owner-sealed):
 *   • Text message        → text preview visible
 *   • Image attachment    → NO visual preview, shows notification
 *                            text "sent an image — tap to view"
 *   • File attachment     → NO visual preview, shows notification
 *                            text "sent a file — tap to view"
 *   The absence of previews for media is deliberate: it pushes the
 *   viewer to open the full chat, which is where media lives and
 *   where delivery reads convert to seen reads.
 *
 * Privacy posture:
 *   • The home feed only renders when the viewer is on their home
 *     screen (NEX button). Per-contact "hide from home feed" toggle
 *     is a follow-up Settings → Contacts affordance — the feed row
 *     rendering respects a client-supplied `hiddenContactIds` set so
 *     the wiring is ready the moment Settings ships it.
 *   • Guest viewers get no feed — they have no inbox. The parent
 *     MobileSplash hides this component entirely when `isGuest` is
 *     true. We do NOT seed fake rows for guests.
 *
 * Backend wiring posture (honesty):
 *   • The row data on this screen is a client-side seeded preview
 *     set — the real messages API isn't wired to the home surface
 *     yet. Rows carry the shape the real endpoint will serve, so
 *     the swap is lossless when the inbox client hook ships.
 *   • Optimistic reply updates (new "self" row inserted after the
 *     parent composer sends) are UI-only — the actual send still
 *     requires the chat-send endpoint.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

/* ────────────────────────────────────────────────────────────────── *
 * Public types                                                       *
 * ────────────────────────────────────────────────────────────────── */

export type FeedRowKind = 'text' | 'image' | 'file' | 'self';

export interface FeedContact {
  /** Stable id used by the parent composer as the reply target. */
  id: string;
  handle: string;
  displayName: string;
  avatar: string | null;
}

export interface FeedRow {
  id: string;
  contact: FeedContact;
  kind: FeedRowKind;
  /** For text messages — the preview text. Ignored for image/file. */
  preview?: string;
  /** Unix epoch ms. Used for the "2m ago" line. */
  at: number;
  /** True until the viewer opens the full chat (not just replies). */
  delivered: boolean;
  /** True on rows the viewer sent themselves (from home or chat). */
  fromSelf?: boolean;
}

/* ────────────────────────────────────────────────────────────────── *
 * Seeded preview set — stand-in until the inbox hook is wired.       *
 * ────────────────────────────────────────────────────────────────── */

const NOW = () => Date.now();
const SEED_ROWS = (now: number): FeedRow[] => [
  {
    id: 'm-01',
    contact: {
      id: 'c-alex',
      handle: 'alex',
      displayName: 'Alex Morgan',
      avatar: '/avatar-presets/av1.png',
    },
    kind: 'text',
    preview: 'hey — did you see the new skyline wallpaper?',
    at: now - 1000 * 60 * 2, // 2m ago
    delivered: true,
  },
  {
    id: 'm-02',
    contact: {
      id: 'c-clare',
      handle: 'clare',
      displayName: 'Clare Benson',
      avatar: '/avatar-presets/av2.png',
    },
    kind: 'image',
    at: now - 1000 * 60 * 9,
    delivered: true,
  },
  {
    id: 'm-03',
    contact: {
      id: 'c-sophie',
      handle: 'sophie',
      displayName: 'Sophie Laurent',
      avatar: '/avatar-presets/av5.png',
    },
    kind: 'text',
    preview: 'thanks! will swing by the shop later this week',
    at: now - 1000 * 60 * 22,
    delivered: true,
  },
  {
    id: 'm-04',
    contact: {
      id: 'c-alex',
      handle: 'alex',
      displayName: 'Alex Morgan',
      avatar: '/avatar-presets/av1.png',
    },
    kind: 'file',
    at: now - 1000 * 60 * 47,
    delivered: true,
  },
  {
    id: 'm-05',
    contact: {
      id: 'c-clare',
      handle: 'clare',
      displayName: 'Clare Benson',
      avatar: '/avatar-presets/av2.png',
    },
    kind: 'text',
    preview: 'ok sounds good — see you then',
    at: now - 1000 * 60 * 90,
    delivered: true,
  },
  {
    id: 'm-06',
    contact: {
      id: 'c-sophie',
      handle: 'sophie',
      displayName: 'Sophie Laurent',
      avatar: '/avatar-presets/av5.png',
    },
    kind: 'text',
    preview: 'thinking about coming over next Saturday',
    at: now - 1000 * 60 * 60 * 3, // 3h
    delivered: true,
  },
];

/* ────────────────────────────────────────────────────────────────── *
 * Props                                                              *
 * ────────────────────────────────────────────────────────────────── */

interface HomeChatFeedProps {
  /** Guest viewers see no feed — rendering is skipped by the parent,
   *  but we also accept this prop for defence-in-depth (returns null
   *  immediately). */
  isGuest: boolean;

  /** Optional override of the seeded row set (real inbox data when
   *  the hook is wired). When omitted, the seeded set is used. */
  rows?: FeedRow[];

  /** Contact ids the viewer has hidden from the home feed via
   *  Settings → Contacts. Rows for these contacts are skipped
   *  entirely (not even an "image sent" notification leaks). */
  hiddenContactIds?: ReadonlySet<string>;

  /** Called when the viewer long-presses a row (~700ms). The parent
   *  MobileSplash uses this to lift the orange "Replying to {name}"
   *  chip + focus the composer. */
  onReplyTarget: (target: FeedContact) => void;

  /** Called when the viewer taps a row (short press). The parent
   *  routes to the full chat — sending tap on the row is the same
   *  user intent as tapping the row in a chat-list app: open it. */
  onOpenChat: (contact: FeedContact) => void;
}

const LONG_PRESS_MS = 700;
const IDLE_RESUME_MS = 5_000;
const PIXELS_PER_SECOND = 14; // marquee drift speed

/* ────────────────────────────────────────────────────────────────── *
 * HomeChatFeed                                                       *
 * ────────────────────────────────────────────────────────────────── */

export default function HomeChatFeed({
  isGuest,
  rows,
  hiddenContactIds,
  onReplyTarget,
  onOpenChat,
}: HomeChatFeedProps) {
  const [ticker, setTicker] = useState(0); // forces a re-render for live "ago" labels
  const [isPaused, setIsPaused] = useState(false);
  const [longPressId, setLongPressId] = useState<string | null>(null);
  const resumeTimerRef = useRef<number | null>(null);

  // Re-render every 30s so "2m ago" stays accurate. Cheap — no DOM
  // work when the row set hasn't changed, React just reconciles the
  // timestamp labels.
  useEffect(() => {
    const id = window.setInterval(() => setTicker((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const liveRows = useMemo(() => {
    const source = rows ?? SEED_ROWS(NOW());
    if (!hiddenContactIds || hiddenContactIds.size === 0) return source;
    return source.filter((r) => !hiddenContactIds.has(r.contact.id));
    // ticker is a dependency so the "ago" labels re-compute when the
    // 30s interval fires above. Harmless for memo correctness.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, hiddenContactIds, ticker]);

  const handlePauseNudge = useCallback(() => {
    setIsPaused(true);
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
    }
    resumeTimerRef.current = window.setTimeout(() => {
      setIsPaused(false);
      resumeTimerRef.current = null;
    }, IDLE_RESUME_MS);
  }, []);

  useEffect(
    () => () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
    },
    []
  );

  // Dynamic marquee duration from measured list height + target
  // speed. Falls back to 24s before the measurement lands.
  const listRef = useRef<HTMLDivElement | null>(null);
  const [marqueeDuration, setMarqueeDuration] = useState<number>(24);
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const measure = () => {
      const h = el.scrollHeight / 2; // scrollHeight includes the duplicate
      if (h > 0) {
        setMarqueeDuration(Math.max(12, h / PIXELS_PER_SECOND));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [liveRows.length]);

  if (isGuest || liveRows.length === 0) return null;

  return (
    <section
      aria-label="Recent messages"
      className="mt-4"
      onPointerDown={handlePauseNudge}
    >
      <div className="mb-1.5 flex items-center justify-between px-0.5">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-white/60">
          <span
            aria-hidden="true"
            className="inline-block h-1.5 w-1.5 rounded-full bg-orange-400 shadow-[0_0_8px_rgba(255,120,30,0.9)]"
          />
          Live
        </div>
        <span className="text-[10px] font-medium text-white/40">
          Hold to reply
        </span>
      </div>

      <div
        className="relative overflow-hidden rounded-2xl bg-black/35 ring-1 ring-inset ring-white/10 shadow-[0_8px_20px_rgba(0,0,0,0.35)]"
        style={{
          // Fade the marquee edges so rows softly appear/disappear
          // instead of hard-cutting at the container edge.
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, #000 12%, #000 88%, transparent 100%)',
          maskImage:
            'linear-gradient(to bottom, transparent 0%, #000 12%, #000 88%, transparent 100%)',
          height: '180px',
        }}
      >
        <div
          ref={listRef}
          className="homefeed-scroll flex flex-col"
          data-paused={isPaused ? 'true' : 'false'}
          // Animation itself lives in the <style> block below and is
          // parameterised through the `--marquee-duration` CSS variable.
          // Driving the pause/resume toggle through a data-attribute
          // (handled in CSS) keeps React out of the animation property
          // entirely — otherwise React 19 warns when it reconciles a
          // mix of the `animation` shorthand with `animationPlayState`.
          style={{ ['--marquee-duration' as string]: `${marqueeDuration}s` }}
        >
          {/* Rendered twice so the -50% translate loop is seamless. */}
          {[...liveRows, ...liveRows].map((row, idx) => (
            <FeedRowItem
              key={`${row.id}-${idx}`}
              row={row}
              isLongPressing={longPressId === `${row.id}-${idx}`}
              onLongPressStart={() => setLongPressId(`${row.id}-${idx}`)}
              onLongPressEnd={() => setLongPressId(null)}
              onActivate={() => onReplyTarget(row.contact)}
              onTap={() => onOpenChat(row.contact)}
            />
          ))}
        </div>
      </div>

      <style
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{
          __html: `
@keyframes homefeed-scroll {
  0%   { transform: translate3d(0, 0, 0); }
  100% { transform: translate3d(0, -50%, 0); }
}
@keyframes homefeed-ringfill {
  0%   { stroke-dashoffset: 75.4; }
  100% { stroke-dashoffset: 0; }
}
.homefeed-scroll {
  animation: homefeed-scroll var(--marquee-duration, 30s) linear infinite;
}
.homefeed-scroll[data-paused="true"] {
  animation-play-state: paused;
}
@media (prefers-reduced-motion: reduce) {
  .homefeed-scroll { animation: none; }
}
`,
        }}
      />
    </section>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Row                                                                *
 * ────────────────────────────────────────────────────────────────── */

function FeedRowItem({
  row,
  isLongPressing,
  onLongPressStart,
  onLongPressEnd,
  onActivate,
  onTap,
}: {
  row: FeedRow;
  isLongPressing: boolean;
  onLongPressStart: () => void;
  onLongPressEnd: () => void;
  onActivate: () => void;
  onTap: () => void;
}) {
  const pressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<number>(0);
  const didActivateRef = useRef<boolean>(false);

  const clearPressTimer = useCallback(() => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  }, []);

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      pressStartRef.current = Date.now();
      didActivateRef.current = false;
      onLongPressStart();
      pressTimerRef.current = window.setTimeout(() => {
        didActivateRef.current = true;
        onActivate();
      }, LONG_PRESS_MS);
    },
    [onActivate, onLongPressStart]
  );

  const handlePointerUpOrCancel = useCallback(() => {
    clearPressTimer();
    const elapsed = Date.now() - pressStartRef.current;
    onLongPressEnd();
    // If the timer never fired and this was a quick tap, route to
    // the full chat. The 120ms floor stops spurious single pixel
    // taps during scroll from counting as clicks.
    if (!didActivateRef.current && elapsed >= 120 && elapsed < LONG_PRESS_MS) {
      onTap();
    }
  }, [clearPressTimer, onLongPressEnd, onTap]);

  useEffect(
    () => () => {
      clearPressTimer();
    },
    [clearPressTimer]
  );

  return (
    <button
      type="button"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUpOrCancel}
      onPointerLeave={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      className={
        'flex items-center gap-3 px-3 py-2.5 text-left transition ' +
        (isLongPressing
          ? 'bg-orange-500/15 ring-1 ring-inset ring-orange-300/55'
          : 'ring-1 ring-inset ring-transparent hover:bg-white/5')
      }
      aria-label={`Reply to ${row.contact.displayName} — hold to reply, tap to open chat`}
    >
      {/* Avatar with long-press ring fill */}
      <span className="relative grid h-10 w-10 shrink-0 place-items-center">
        {row.contact.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={row.contact.avatar}
            alt=""
            className="h-10 w-10 rounded-full object-cover ring-1 ring-inset ring-white/15"
            draggable={false}
          />
        ) : (
          <span className="grid h-10 w-10 place-items-center rounded-full bg-black/60 text-[13px] font-black text-white ring-1 ring-inset ring-white/15">
            {row.contact.displayName.slice(0, 1).toUpperCase()}
          </span>
        )}
        {/* Fill-ring reveals the long-press timer */}
        {isLongPressing && (
          <svg
            aria-hidden="true"
            viewBox="0 0 28 28"
            className="pointer-events-none absolute -inset-0.5 h-11 w-11 -rotate-90"
          >
            <circle
              cx="14"
              cy="14"
              r="12"
              fill="none"
              stroke="#ff8a2a"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="75.4"
              strokeDashoffset="75.4"
              style={{
                animation: `homefeed-ringfill ${LONG_PRESS_MS}ms linear forwards`,
              }}
            />
          </svg>
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[13px] font-bold text-white">
            {row.contact.displayName}
          </span>
          <span className="shrink-0 text-[10px] font-medium text-white/50">
            {formatAgo(row.at)}
          </span>
        </span>
        <PreviewLine row={row} />
      </span>

      {/* Delivered-but-not-seen indicator. Replying from home does
          NOT flip this — only opening the full chat does. */}
      {row.delivered && !row.fromSelf && (
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rounded-full bg-orange-400 shadow-[0_0_8px_rgba(255,120,30,0.8)]"
        />
      )}
    </button>
  );
}

function PreviewLine({ row }: { row: FeedRow }) {
  switch (row.kind) {
    case 'text':
      return (
        <span className="mt-0.5 block truncate text-[12px] text-white/70">
          {row.preview ?? ''}
        </span>
      );
    case 'image':
      return (
        <span className="mt-0.5 flex items-center gap-1 text-[12px] text-orange-200/85">
          <PhotoIcon /> sent an image — tap to view
        </span>
      );
    case 'file':
      return (
        <span className="mt-0.5 flex items-center gap-1 text-[12px] text-orange-200/85">
          <PaperclipIcon /> sent a file — tap to view
        </span>
      );
    case 'self':
      return (
        <span className="mt-0.5 block truncate text-[12px] text-white/55">
          <span className="font-semibold text-white/70">You:</span>{' '}
          {row.preview ?? ''}
        </span>
      );
  }
}

/* ────────────────────────────────────────────────────────────────── *
 * Formatting + icons                                                 *
 * ────────────────────────────────────────────────────────────────── */

function formatAgo(at: number): string {
  const diffMs = Date.now() - at;
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `${days}d`;
}

function PhotoIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3 w-3"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.5" />
      <path d="M21 17l-5-5-9 9" />
    </svg>
  );
}

function PaperclipIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3 w-3"
    >
      <path d="M21 10l-9 9a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8" />
    </svg>
  );
}
