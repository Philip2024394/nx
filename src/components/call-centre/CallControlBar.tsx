'use client';
/**
 * CallControlBar — seven-button bottom controls matching the nexapp
 * calls-chrome contract.
 *
 * Layout (left → right):
 *   Mute · Camera · [END CALL — red, larger] · Add · Chat · Participants · More
 *
 * Wired controls: Mute, Camera, End Call, Add (opens contact picker).
 *
 * Coming-later controls: Chat, Participants, More — rendered at 60%
 * opacity with disabled + aria-label suffix "· coming later" so the
 * UI never lies about what's live.
 *
 * End-call palette is the sealed dark red (#C0392B) so it matches the
 * directory pin + the peer-call engine's "danger" red elsewhere.
 */
import type { ReactNode } from 'react';

export interface CallControlBarProps {
  muted: boolean;
  cameraOff?: boolean;
  showCamera?: boolean;
  onToggleMute: () => void;
  onToggleCamera?: () => void;
  onEnd: () => void;
  onAdd?: () => void;
  /** Optional handlers — when supplied, the button is live (not "coming later"). */
  onChat?: () => void;
  onParticipants?: () => void;
  onMore?: () => void;
  /** Unread-pill count on the Chat button (in-call chat). Hidden when 0. */
  chatUnread?: number;
  /** Participant count badge. Hidden when undefined. */
  participantCount?: number;
}

export default function CallControlBar(props: CallControlBarProps) {
  const {
    muted,
    cameraOff = false,
    showCamera = true,
    onToggleMute,
    onToggleCamera,
    onEnd,
    onAdd,
    onChat,
    onParticipants,
    onMore,
    chatUnread = 0,
    participantCount,
  } = props;

  return (
    <div
      role="toolbar"
      aria-label="Call controls"
      className="pointer-events-auto mx-auto flex w-full max-w-[460px] items-center justify-between gap-2 rounded-full bg-black/60 px-3 py-2 ring-1 ring-white/10 backdrop-blur-md"
    >
      <Ctl
        label={muted ? 'Unmute' : 'Mute'}
        onClick={onToggleMute}
        active={muted}
        tone={muted ? 'danger' : 'neutral'}
      >
        {muted ? <MicOffIcon /> : <MicIcon />}
      </Ctl>

      {showCamera ? (
        <Ctl
          label={cameraOff ? 'Camera on' : 'Camera off'}
          onClick={onToggleCamera ?? (() => undefined)}
          active={cameraOff}
          tone={cameraOff ? 'danger' : 'neutral'}
        >
          {cameraOff ? <VideoOffIcon /> : <VideoIcon />}
        </Ctl>
      ) : (
        <ComingLater label="Speaker">
          <SpeakerIcon />
        </ComingLater>
      )}

      <Ctl label="End call" onClick={onEnd} tone="end">
        <EndIcon />
      </Ctl>

      <Ctl
        label="Add to call"
        onClick={onAdd ?? (() => undefined)}
        tone="brand"
        disabled={!onAdd}
      >
        <AddIcon />
      </Ctl>

      {onChat ? (
        <CtlWithBadge label="Chat" onClick={onChat} badge={chatUnread > 0 ? chatUnread : undefined}>
          <ChatIcon />
        </CtlWithBadge>
      ) : (
        <ComingLater label="Chat">
          <ChatIcon />
        </ComingLater>
      )}

      {onParticipants ? (
        <CtlWithBadge
          label="Participants"
          onClick={onParticipants}
          badge={participantCount !== undefined && participantCount > 0 ? participantCount : undefined}
        >
          <PeopleIcon />
        </CtlWithBadge>
      ) : (
        <ComingLater label="Participants">
          <PeopleIcon />
        </ComingLater>
      )}

      {onMore ? (
        <Ctl label="More" onClick={onMore} tone="neutral">
          <MoreIcon />
        </Ctl>
      ) : (
        <ComingLater label="More">
          <MoreIcon />
        </ComingLater>
      )}
    </div>
  );
}

function CtlWithBadge({
  label,
  onClick,
  children,
  badge,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  badge?: number;
}) {
  return (
    <div className="relative">
      <Ctl label={label} onClick={onClick} tone="neutral">
        {children}
      </Ctl>
      {badge !== undefined && (
        <span
          aria-hidden
          className="pointer-events-none absolute -right-0.5 -top-0.5 grid h-4 min-w-[1rem] place-items-center rounded-full bg-brand-500 px-1 text-[9px] font-bold text-white ring-2 ring-black/80"
        >
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </div>
  );
}

function Ctl({
  label,
  onClick,
  children,
  active = false,
  disabled = false,
  tone = 'neutral',
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  active?: boolean;
  disabled?: boolean;
  tone?: 'neutral' | 'brand' | 'danger' | 'end';
}) {
  const sizeClass = tone === 'end' ? 'h-14 w-14' : 'h-11 w-11';
  const palette =
    tone === 'end'
      ? 'bg-[#C0392B] hover:bg-[#d4493a] text-white shadow-[0_4px_14px_rgba(192,57,43,0.5)]'
      : tone === 'brand'
        ? 'bg-brand-500 hover:bg-brand-600 text-white shadow-[0_2px_10px_rgba(255,114,0,0.45)]'
        : tone === 'danger'
          ? 'bg-red-600 hover:bg-red-500 text-white'
          : active
            ? 'bg-brand-500/25 text-brand-400 ring-1 ring-brand-500/50'
            : 'bg-white/10 hover:bg-white/15 text-white ring-1 ring-white/10';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={
        'grid shrink-0 place-items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ' +
        sizeClass +
        ' ' +
        palette
      }
    >
      {children}
    </button>
  );
}

function ComingLater({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled
      aria-label={`${label} · coming later`}
      title={`${label} · coming later`}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/5 text-white/60 opacity-60 ring-1 ring-white/10"
    >
      {children}
    </button>
  );
}

/* ---------- icons (inline so we don't pull a sprite sheet) -------- */

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zm7 9a1 1 0 1 0-2 0 5 5 0 0 1-10 0 1 1 0 1 0-2 0 7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 12z" />
    </svg>
  );
}
function MicOffIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <path d="M12 3a3 3 0 0 0-3 3v3.6l6 6V6a3 3 0 0 0-3-3zm7 9a1 1 0 1 0-2 0 5 5 0 0 1-.42 2L17.9 15.5A7 7 0 0 0 19 12zM3.3 2.3 2 3.6 7.3 8.9A7 7 0 0 0 11 18.92V21h2v-2.08A7 7 0 0 0 16.08 18l4.32 4.3 1.3-1.3L3.3 2.3z" />
    </svg>
  );
}
function VideoIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <rect x="2" y="6" width="14" height="12" rx="2.5" />
      <path d="M16 10.5v3l4.3 2.4a1 1 0 0 0 1.5-.87V9a1 1 0 0 0-1.5-.87L16 10.5z" />
    </svg>
  );
}
function VideoOffIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <path d="M3.3 2.3 2 3.6l2 2V18a2 2 0 0 0 2 2h8.4l5.3 5.3 1.3-1.3L3.3 2.3zM16 11.5l5.9-3.3a.5.5 0 0 1 .7.4V15l-6.6-3.5z" />
    </svg>
  );
}
function EndIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden>
      <path d="M12 9.5c-2.9 0-5.65.65-7.9 1.9a1.5 1.5 0 0 0-.7 1.9l.9 2.1a1.5 1.5 0 0 0 1.95.75l2.2-1a1.5 1.5 0 0 0 .9-1.35v-1.5a11.5 11.5 0 0 1 5.3 0v1.5a1.5 1.5 0 0 0 .9 1.35l2.2 1a1.5 1.5 0 0 0 1.95-.75l.9-2.1a1.5 1.5 0 0 0-.7-1.9A17.4 17.4 0 0 0 12 9.5z" />
    </svg>
  );
}
function AddIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <path d="M3 10v4a2 2 0 0 0 2 2h3l5 4V4L8 8H5a2 2 0 0 0-2 2zm13.5 2a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z" />
    </svg>
  );
}
function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
    </svg>
  );
}
function PeopleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <path d="M9 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm7 1a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-1.9 0-5.7 1-5.7 3V20H22v-2c0-2-3.8-3-6-3zM9 14c-2.7 0-8 1.3-8 4v2h9v-2c0-1 .4-2 1.4-2.8A14 14 0 0 0 9 14z" />
    </svg>
  );
}
function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </svg>
  );
}
