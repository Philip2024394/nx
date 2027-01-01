'use client';
/**
 * CallStageClient — full-screen call stage shared by /call-centre/voice
 * and /call-centre/video.
 *
 * Responsibilities:
 *   • Owns a single local MediaStream via `useCallMedia` (mic + optional cam).
 *   • Renders a primary self-tile + up to 3 "remote" tiles.
 *   • Hosts the 7-button CallControlBar + the AddToCallModal.
 *   • Tracks call duration, a connection-quality placeholder ("Measuring…"),
 *     and the state machine idle → requesting-media → connecting → live → ended.
 *   • Routes back to /call-centre on End Call.
 *
 * Honest scope (NX has no signalling yet):
 *   Remote tiles are LOCAL placeholders — adding a contact slots a tile
 *   into the grid labelled "Waiting · signalling not wired" so the UI
 *   doesn't pretend a peer answered. The engine deliberately never flips
 *   quality off "Measuring…" until a real RTCPeerConnection exists.
 */
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import ParticipantTile from './ParticipantTile';
import CallControlBar from './CallControlBar';
import AddToCallModal, { type AddToCallContact } from './AddToCallModal';
import { useCallMedia } from './useCallMedia';
import StatsPills from './StatsPills';
import LowBatteryBanner from './LowBatteryBanner';
import { useCallDiagnostics } from './useBatteryEstimate';

export interface CallStageClientProps {
  mediaType: 'audio' | 'video';
  selfName: string;
  selfImageUrl?: string | null;
  /** Pool of contacts available to add. Pass [] for a dry stage. */
  contacts: readonly AddToCallContact[];
  /** Optional pre-attached peer (e.g., the chat partner you called from). */
  initialPeer?: AddToCallContact | null;
  /** Called when the user exits (End call) — if omitted, routes back to /call-centre. */
  onExit?: () => void;
  /** Called when the user taps the header back/close chevron — if omitted, same as onExit. */
  onBack?: () => void;
}

interface StagePeer extends AddToCallContact {
  joinedAt: number;
  pending: boolean;
}

type StageStatus = 'requesting' | 'connecting' | 'live' | 'ended';

const MAX_REMOTE_PEERS = 3; // self + 3 = 4 cap, same as nexapp's sealed cap

export default function CallStageClient({
  mediaType,
  selfName,
  selfImageUrl = null,
  contacts,
  initialPeer = null,
  onExit,
  onBack,
}: CallStageClientProps) {
  const router = useRouter();

  const media = useCallMedia({ kind: mediaType, autoStart: true });

  // Passive battery-aware diagnostics, scoped to THIS call's mode.
  // The hook resets drain samples on mode flip, so video drain never
  // leaks into a later voice estimate (or vice versa). `active` is
  // gated on media.status === 'live' so pre-live permission prompts
  // don't accrue bogus samples.
  const callMode = mediaType === 'video' ? 'video' : 'voice';
  const diag = useCallDiagnostics({ active: media.status === 'live', mode: callMode });

  const [peers, setPeers] = useState<StagePeer[]>(() =>
    initialPeer
      ? [{ ...initialPeer, joinedAt: Date.now(), pending: true }]
      : [],
  );
  const [addOpen, setAddOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [callStartedAt, setCallStartedAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [chatMessages, setChatMessages] = useState<Array<{ id: string; author: string; text: string; at: number }>>([]);
  const [chatDraft, setChatDraft] = useState('');

  // Timer — starts when media goes live. Pure visual.
  useEffect(() => {
    if (media.status === 'live' && callStartedAt === null) {
      setCallStartedAt(Date.now());
    }
  }, [media.status, callStartedAt]);

  useEffect(() => {
    if (callStartedAt === null) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [callStartedAt]);

  const status: StageStatus =
    media.status === 'requesting'
      ? 'requesting'
      : media.status === 'live'
        ? peers.length === 0
          ? 'connecting'
          : 'live'
        : 'ended';

  // Grid layout — mirrors nexapp's primary/medium/small sizing contract.
  const tiles = useMemo(() => {
    const self = {
      id: 'self',
      name: selfName,
      imageUrl: selfImageUrl,
      isSelf: true,
    };
    return { self, remotes: peers };
  }, [selfName, selfImageUrl, peers]);

  const totalParticipants = 1 + peers.length;

  function handleEnd() {
    media.stop();
    if (onExit) {
      onExit();
    } else {
      router.push('/call-centre');
    }
  }

  function handleBack() {
    // Header "back" — leaves the stage but does NOT fully end the call
    // flow. Defaults to the same behaviour as End when no back handler
    // is supplied (stand-alone /call-centre/video route).
    media.stop();
    if (onBack) {
      onBack();
    } else if (onExit) {
      onExit();
    } else {
      router.push('/call-centre');
    }
  }

  function handleInvite(c: AddToCallContact) {
    setPeers((prev) => {
      if (prev.length >= MAX_REMOTE_PEERS) return prev;
      if (prev.some((p) => p.id === c.id)) return prev;
      return [...prev, { ...c, joinedAt: Date.now(), pending: true }];
    });
    // Auto-dismiss after a short beat so the stage transition feels snappy
    setTimeout(() => setAddOpen(false), 300);
  }

  function handleDropPeer(id: string) {
    setPeers((prev) => prev.filter((p) => p.id !== id));
  }

  const elapsedSeconds =
    callStartedAt === null ? 0 : Math.floor((Date.now() - callStartedAt) / 1000);
  const timer = formatDuration(elapsedSeconds + tick * 0); // tick forces rerender

  const statusLabel =
    status === 'requesting'
      ? mediaType === 'video'
        ? 'Requesting camera…'
        : 'Requesting microphone…'
      : status === 'connecting'
        ? 'Waiting for someone to join'
        : status === 'live'
          ? timer
          : 'Call ended';

  const gridClass =
    peers.length === 0
      ? 'grid-cols-1'
      : peers.length === 1
        ? 'grid-cols-1 sm:grid-cols-2'
        : peers.length === 2
          ? 'grid-cols-2'
          : 'grid-cols-2';

  return (
    <div
      className="absolute inset-0 z-20 flex flex-col overflow-hidden text-white"
      style={{ paddingTop: 'max(36px, env(safe-area-inset-top))' }}
    >
      {/* Home wallpaper + scrim + Call Centre dark overlay — matches the
          in-chat CallCentre so the stage reads as the same product
          surface instead of a disconnected modal (owner directive
          2026-12-31: "same background as call page on nx app"). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: "url('/nex-wallpaper-phone.png?v=2')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-black/30 to-black/70"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/60 via-black/80 to-black/90 backdrop-blur-sm"
      />

      {/* Top ribbon — participants + timer + "Measuring…" quality */}
      <header className="relative z-10 flex items-start justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleBack}
            aria-label={onBack ? 'Back to Call Centre' : 'Close call'}
            title={onBack ? 'Back to Call Centre' : 'Close call'}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-black/55 text-white ring-1 ring-brand-500/40 hover:bg-black/75"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
          <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-500/25 ring-1 ring-brand-500/50 text-brand-400">
            {mediaType === 'video' ? <HeaderVideoIcon /> : <HeaderPhoneIcon />}
          </span>
          <div className="leading-tight">
            <div className="text-[13px] font-bold">
              {mediaType === 'video' ? 'Video call' : 'Voice call'}
            </div>
            <div className="text-[10.5px] text-white/70">
              {totalParticipants} {totalParticipants === 1 ? 'person' : 'people'} · {statusLabel}
            </div>
          </div>
        </div>
        {/* Honest stats pair — replaces the former "Measuring…"
            placeholder. Talk time ticks from the real callStartedAt
            timestamp (local clock). Battery reads the Battery Status
            API on Chromium and literally renders `Unavailable` on
            iOS Safari / Firefox — sealed 2026-12-31, no interpolation. */}
        <div className="w-[260px] shrink-0">
          <StatsPills
            callStartedAt={callStartedAt}
            compact
            battery={diag.battery}
            estimate={diag.estimate}
          />
        </div>
      </header>

      {/* Low-battery banner — only fires at ≤20% and not charging.
          Passive: never touches the MediaStream or peer connections,
          never interrupts the call. Mode-aware copy (video gets the
          "switch to voice" suggestion; voice does not). */}
      <div className="relative z-10">
        <LowBatteryBanner battery={diag.battery} estimate={diag.estimate} callMode={callMode} />
      </div>

      {/* Tile grid */}
      <div className="no-scrollbar relative z-10 flex-1 min-h-0 overflow-y-auto px-3 pb-3">
        <div className={'grid gap-2 ' + gridClass}>
          <ParticipantTile
            id={tiles.self.id}
            name={tiles.self.name}
            imageUrl={tiles.self.imageUrl}
            stream={media.stream}
            muted={media.muted}
            videoOff={mediaType !== 'video' || media.cameraOff}
            isSelf
            size={peers.length === 0 ? 'primary' : 'medium'}
            quality={null}
            honestFootnote={
              media.status === 'denied'
                ? 'Permission denied'
                : media.status === 'error'
                  ? 'Device error'
                  : null
            }
          />

          {tiles.remotes.map((p) => (
            <div key={p.id} className="relative">
              <ParticipantTile
                id={p.id}
                name={p.displayName}
                imageUrl={p.imageUrl ?? null}
                stream={null}
                muted={false}
                videoOff
                size="medium"
                quality={null}
                honestFootnote="Waiting · signalling not wired"
              />
              <button
                type="button"
                onClick={() => handleDropPeer(p.id)}
                aria-label={`Remove ${p.displayName} from call`}
                className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/55 text-white/80 ring-1 ring-white/10 backdrop-blur-sm hover:bg-black/75"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M6 18L18 6" />
                </svg>
              </button>
            </div>
          ))}
        </div>

        {mediaType === 'video' && media.status === 'live' && (
          <div className="mt-2 flex justify-center">
            <button
              type="button"
              onClick={() => void media.flipCamera()}
              className="rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-semibold text-white/85 ring-1 ring-brand-500/40 hover:bg-black/75"
            >
              Flip camera ({media.facing === 'user' ? 'front' : 'back'})
            </button>
          </div>
        )}
      </div>

      {/* Bottom controls */}
      <footer className="relative z-10 shrink-0 px-3 pb-4 pt-2">
        <CallControlBar
          muted={media.muted}
          cameraOff={media.cameraOff}
          showCamera={mediaType === 'video'}
          onToggleMute={media.toggleMute}
          onToggleCamera={media.toggleCameraOff}
          onEnd={handleEnd}
          onAdd={peers.length < MAX_REMOTE_PEERS ? () => setAddOpen(true) : undefined}
          onChat={() => setChatOpen(true)}
          onParticipants={() => setParticipantsOpen(true)}
          onMore={() => setMoreOpen(true)}
          participantCount={totalParticipants}
        />
        <p className="mx-auto mt-2 max-w-[360px] text-center text-[10px] leading-snug text-white/55">
          Local preview only — peer signalling is not wired in this build, so adding a contact creates a placeholder tile.
        </p>
      </footer>

      {/* In-call chat drawer — local-only until signalling lands. */}
      {chatOpen && (
        <SheetOverlay title="In-call chat" onClose={() => setChatOpen(false)}>
          <div className="flex flex-1 min-h-0 flex-col">
            <div className="no-scrollbar flex-1 min-h-0 overflow-y-auto space-y-2 px-3 py-2">
              {chatMessages.length === 0 ? (
                <p className="mt-4 text-center text-[11px] text-white/55">
                  No messages yet. In-call chat stays on this device until peer signalling is wired.
                </p>
              ) : (
                chatMessages.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-brand-500/30 bg-gradient-to-b from-ink-700/80 to-ink-800/80 px-3 py-2 text-[12px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                  >
                    <div className="text-[10px] font-extrabold uppercase tracking-wide text-brand-300">
                      {m.author}
                    </div>
                    <div className="mt-0.5 whitespace-pre-wrap text-white/95">
                      {m.text}
                    </div>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const text = chatDraft.trim();
                if (!text) return;
                setChatMessages((prev) => [
                  ...prev,
                  { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, author: selfName, text, at: Date.now() },
                ]);
                setChatDraft('');
              }}
              className="flex gap-2 border-t border-brand-500/20 bg-black/60 px-3 py-2.5"
            >
              <input
                value={chatDraft}
                onChange={(e) => setChatDraft(e.currentTarget.value)}
                placeholder="Write a note…"
                className="min-w-0 flex-1 rounded-full bg-black/40 px-3.5 py-2 text-[12px] text-white placeholder:text-white/40 ring-1 ring-brand-500/30 focus:outline-none focus:ring-brand-500/70"
              />
              <button
                type="submit"
                disabled={chatDraft.trim().length === 0}
                className="rounded-full bg-brand-500 px-4 py-2 text-[11px] font-bold text-white shadow-[0_4px_12px_rgba(255,114,0,0.45)] ring-1 ring-brand-500/80 hover:bg-brand-400 disabled:opacity-40 disabled:shadow-none"
              >
                Send
              </button>
            </form>
          </div>
        </SheetOverlay>
      )}

      {/* Participants drawer */}
      {participantsOpen && (
        <SheetOverlay title={`Participants · ${totalParticipants}`} onClose={() => setParticipantsOpen(false)}>
          <ul className="no-scrollbar flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-2" role="list">
            <li className="flex items-center gap-3 rounded-2xl border-2 border-brand-500/80 bg-gradient-to-b from-ink-700 via-ink-800 to-black px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.25)]">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-500 text-[12px] font-black text-white ring-2 ring-brand-500/80 shadow-[0_4px_12px_rgba(255,114,0,0.5)]">
                {selfName.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-bold text-white">
                  {selfName} <span className="font-medium text-brand-300/80">(you)</span>
                </div>
                <div className="text-[10.5px] text-ink-300">
                  {media.muted ? 'Muted' : 'Mic on'}
                  {mediaType === 'video' ? (media.cameraOff ? ' · camera off' : ' · camera on') : ''}
                </div>
              </div>
            </li>
            {peers.map((p) => (
              <li
                key={p.id}
                className="flex items-center gap-3 rounded-2xl border-2 border-brand-500/60 bg-gradient-to-b from-ink-700/90 via-ink-800/90 to-black/90 px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_3px_10px_rgba(255,114,0,0.15)]"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-black/60 text-[12px] font-black text-white ring-1 ring-brand-500/40">
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imageUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    p.displayName.slice(0, 1).toUpperCase()
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12.5px] font-bold text-white">{p.displayName}</div>
                  <div className="text-[10.5px] text-ink-300">Waiting · signalling not wired</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDropPeer(p.id)}
                  className="rounded-full bg-black/55 px-3 py-1 text-[10px] font-semibold text-white/90 ring-1 ring-brand-500/40 hover:bg-black/75"
                >
                  Remove
                </button>
              </li>
            ))}
            {peers.length < MAX_REMOTE_PEERS && (
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setParticipantsOpen(false);
                    setAddOpen(true);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand-500/60 bg-brand-500/[0.06] px-3 py-2.5 text-[12px] font-bold text-brand-300 hover:border-brand-500 hover:bg-brand-500/10 hover:text-brand-200"
                >
                  <span aria-hidden className="text-[16px] leading-none">+</span>
                  Add someone to this call
                </button>
              </li>
            )}
          </ul>
        </SheetOverlay>
      )}

      {/* More-actions sheet */}
      {moreOpen && (
        <SheetOverlay title="More" onClose={() => setMoreOpen(false)}>
          <div className="no-scrollbar flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
            {mediaType === 'video' && media.status === 'live' && (
              <MoreActionRow
                label="Flip camera"
                subtitle={`Currently ${media.facing === 'user' ? 'front' : 'back'}-facing`}
                icon={
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                    <path d="M6 7V4h3v3h6V4h3v3h3v12H3V7h3Zm6 10a4 4 0 1 0-4-4h2a2 2 0 1 1 2 2v2Z" />
                  </svg>
                }
                onClick={() => {
                  setMoreOpen(false);
                  void media.flipCamera();
                }}
              />
            )}
            <MoreActionRow
              active={media.muted}
              label={media.muted ? 'Unmute microphone' : 'Mute microphone'}
              subtitle={media.muted ? 'Others will hear you again' : 'Others will not hear you'}
              icon={
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                  <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm7 9a7 7 0 0 1-14 0h2a5 5 0 0 0 10 0h2Z" />
                </svg>
              }
              onClick={() => {
                setMoreOpen(false);
                media.toggleMute();
              }}
            />
            {mediaType === 'video' && (
              <MoreActionRow
                active={media.cameraOff}
                label={media.cameraOff ? 'Turn camera on' : 'Turn camera off'}
                subtitle={media.cameraOff ? 'Stage shows your name tile' : 'Live preview resumes'}
                icon={
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                    <rect x="2" y="6" width="14" height="12" rx="2.5" />
                    <path d="M16 10.5v3l4.3 2.4a1 1 0 0 0 1.5-.87V9a1 1 0 0 0-1.5-.87L16 10.5Z" />
                  </svg>
                }
                onClick={() => {
                  setMoreOpen(false);
                  media.toggleCameraOff();
                }}
              />
            )}
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-brand-500/20 bg-brand-500/[0.06] px-3 py-2.5 text-[10.5px] leading-snug text-brand-200/90">
              <span
                aria-hidden
                className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand-500/25 text-[9px] font-black text-brand-300 ring-1 ring-brand-500/40"
              >
                i
              </span>
              <span>
                Call recording, background blur and meeting link are not wired in this build.
              </span>
            </div>
          </div>
        </SheetOverlay>
      )}

      <AddToCallModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onInvite={handleInvite}
        contacts={contacts}
        mediaType={mediaType}
        alreadyOnCall={peers.map((p) => p.id)}
      />
    </div>
  );
}

function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/**
 * MoreActionRow — Settings-tile-styled row used inside the More sheet.
 * Matches the NEX Directory / Call Centre menu language: 2px brand rim,
 * tinted-black gradient, orange icon chip, inner highlight + orange
 * ambient glow, lifted hover. `active` paints a solid-orange icon chip
 * so toggled states (muted / camera off) read as the primary action.
 */
function MoreActionRow({
  label,
  subtitle,
  icon,
  onClick,
  active = false,
}: {
  label: string;
  subtitle: string;
  icon: React.ReactNode;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        'group flex w-full items-center gap-3 rounded-2xl border-2 border-brand-500/70 ' +
        'bg-gradient-to-b from-ink-700 via-ink-800 to-black px-3.5 py-3 text-left ' +
        'shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.2)] ' +
        'transition hover:border-brand-500 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_5px_14px_rgba(255,114,0,0.35)] ' +
        'active:translate-y-px focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50'
      }
    >
      <span
        aria-hidden
        className={
          'grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 transition-transform group-hover:scale-105 ' +
          (active
            ? 'bg-brand-500 text-white ring-brand-500 shadow-[0_4px_12px_rgba(255,114,0,0.5)]'
            : 'bg-black/50 text-brand-400 ring-brand-500/40 drop-shadow-[0_1px_2px_rgba(255,114,0,0.35)]')
        }
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[13px] font-bold tracking-tight text-white leading-tight">
          {label}
        </span>
        <span className="text-[11px] leading-snug text-ink-300">
          {subtitle}
        </span>
      </span>
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="h-5 w-5 shrink-0 text-brand-400 transition-transform group-hover:translate-x-0.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M9 6l6 6-6 6" />
      </svg>
    </button>
  );
}

function SheetOverlay({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  // Sheet chrome mirrors the Settings / NEX Directory tile language:
  // 2px brand rim, tinted-black vertical gradient, inner highlight +
  // orange ambient glow. Replaces the previous flat ink-900 glass that
  // was reading as "dead" alongside the orange product theme.
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="absolute inset-x-0 bottom-0 top-[25%] z-40 flex flex-col overflow-hidden rounded-t-3xl border-2 border-b-0 border-brand-500/80 bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_-18px_40px_rgba(0,0,0,0.55),0_-6px_18px_rgba(255,114,0,0.25)] backdrop-blur-md"
    >
      <div className="flex items-center justify-between border-b border-brand-500/20 px-4 py-2.5">
        <h3 className="text-[13px] font-extrabold tracking-tight text-white">
          {title}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white/90 ring-1 ring-brand-500/40 hover:bg-black/75"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M6 18L18 6" />
          </svg>
        </button>
      </div>
      {children}
    </div>
  );
}

function HeaderPhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M4.5 3.5a2 2 0 0 1 2-2h2.4a1 1 0 0 1 .97.76l1.18 4.72a1 1 0 0 1-.5 1.13l-1.9 1.03a13 13 0 0 0 5.72 5.72l1.03-1.9a1 1 0 0 1 1.13-.5l4.72 1.18a1 1 0 0 1 .76.97V18a2 2 0 0 1-2 2A17.5 17.5 0 0 1 4.5 3.5z" />
    </svg>
  );
}
function HeaderVideoIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <rect x="2" y="6" width="14" height="12" rx="2.5" />
      <path d="M16 10.5v3l4.3 2.4a1 1 0 0 0 1.5-.87V9a1 1 0 0 0-1.5-.87L16 10.5z" />
    </svg>
  );
}
