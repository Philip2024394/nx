'use client';
/**
 * CallCentreHubClient — the 3-tile decision page for /call-centre.
 *
 * Tiles:
 *   • Voice call   → /call-centre/voice
 *   • Video call   → /call-centre/video
 *   • Camera       → /call-centre/camera (still capture)
 *
 * Styling matches the in-chat CallCentre panel so the two surfaces feel
 * like one product: same tinted-black tile language with a brand-rim
 * and ambient glow, same orange handset in the hero.
 */
import Link from 'next/link';

export interface CallCentreHubClientProps {
  displayName: string;
  isGuest: boolean;
}

export default function CallCentreHubClient({
  displayName,
  isGuest,
}: CallCentreHubClientProps) {
  return (
    <div
      className="relative flex min-h-full flex-1 flex-col overflow-hidden text-white"
      style={{ paddingTop: 'max(36px, env(safe-area-inset-top))' }}
    >
      {/* Home wallpaper layer — same asset MobileSplash paints (owner
          directive 2026-12-31 "same background as call page on nx app").
          Keeps the Call Centre visually continuous with the home surface. */}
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
      {/* Scrim (matches MobileSplash) — lets the photo read while giving
          the hero + tiles enough contrast. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/15 via-black/35 to-black/75"
      />

      <div className="relative z-10 mx-auto w-full max-w-[460px] flex-1 px-4 py-4">
        <header className="mb-4 text-center">
          <div
            aria-hidden
            className="mx-auto mb-2 grid h-14 w-14 place-items-center rounded-full bg-brand-500 shadow-[0_10px_28px_rgba(255,114,0,0.45)]"
          >
            <PhoneBig />
          </div>
          <h1 className="text-lg font-extrabold tracking-tight">Call Centre</h1>
          <p className="mt-1 text-[12px] leading-snug text-white/70">
            {isGuest
              ? 'Pick a call type — your mic and camera will preview locally.'
              : `Hi ${displayName.split(' ')[0] ?? displayName}, pick how you want to connect.`}
          </p>
        </header>

        <ul className="flex flex-col gap-3" role="list">
          <HubTile
            href="/call-centre/voice"
            icon={<PhoneIcon />}
            label="Voice call"
            subtitle="Microphone-only stage with live audio level and mute"
          />
          <HubTile
            href="/call-centre/video"
            icon={<VideoIcon />}
            label="Video call"
            subtitle="Multi-tile stage up to 4 people · front/back camera flip"
          />
          <HubTile
            href="/call-centre/camera"
            icon={<CameraIcon />}
            label="Camera"
            subtitle="Snap a photo and send it into chat"
          />
        </ul>

        <section className="mt-5 rounded-2xl border border-brand-500/25 bg-black/40 p-3 text-[11.5px] leading-relaxed text-white/75">
          <p className="font-semibold text-brand-400">Honest preview</p>
          <p className="mt-1">
            Local devices (mic + camera) are real. Peer-to-peer signalling, ringing, and group routing are not wired yet — the stages make this explicit so nothing pretends to be live.
          </p>
        </section>
      </div>

      <footer className="relative z-10 mx-auto flex w-full max-w-[460px] shrink-0 justify-between gap-2 px-4 pb-5">
        <Link
          href="/inbox"
          className="rounded-full bg-black/55 px-5 py-2 text-xs font-semibold text-white ring-1 ring-brand-500/40 hover:bg-black/70"
        >
          Back to inbox
        </Link>
        <Link
          href="/find-friends"
          className="rounded-full bg-brand-500 px-5 py-2 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(255,114,0,0.4)] hover:bg-brand-600"
        >
          Find friends
        </Link>
      </footer>
    </div>
  );
}

function HubTile({
  href,
  icon,
  label,
  subtitle,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  subtitle: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className={
          'group flex w-full items-center gap-3 rounded-2xl border-2 border-brand-500/80 ' +
          'bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white ' +
          'px-4 py-3.5 text-left min-h-[70px] transition active:translate-y-px ' +
          'shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.2)] ' +
          'hover:border-brand-500 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_6px_16px_rgba(255,114,0,0.4)] ' +
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40'
        }
      >
        <span
          aria-hidden
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-black/50 text-brand-500 ring-1 ring-brand-500/40 drop-shadow-[0_1px_3px_rgba(255,114,0,0.4)] transition-transform group-hover:scale-105"
        >
          {icon}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[15px] font-bold leading-tight text-white">
            {label}
          </span>
          <span className="text-[11.5px] leading-snug text-ink-300">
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
      </Link>
    </li>
  );
}

function PhoneBig() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7 text-white" fill="currentColor" aria-hidden>
      <path d="M4.5 3.5a2 2 0 0 1 2-2h2.4a1 1 0 0 1 .97.76l1.18 4.72a1 1 0 0 1-.5 1.13l-1.9 1.03a13 13 0 0 0 5.72 5.72l1.03-1.9a1 1 0 0 1 1.13-.5l4.72 1.18a1 1 0 0 1 .76.97V18a2 2 0 0 1-2 2A17.5 17.5 0 0 1 4.5 3.5z" />
    </svg>
  );
}
function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden>
      <path d="M4.5 3.5a2 2 0 0 1 2-2h2.4a1 1 0 0 1 .97.76l1.18 4.72a1 1 0 0 1-.5 1.13l-1.9 1.03a13 13 0 0 0 5.72 5.72l1.03-1.9a1 1 0 0 1 1.13-.5l4.72 1.18a1 1 0 0 1 .76.97V18a2 2 0 0 1-2 2A17.5 17.5 0 0 1 4.5 3.5z" />
    </svg>
  );
}
function VideoIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden>
      <rect x="2" y="6" width="14" height="12" rx="2.5" />
      <path d="M16 10.5v3l4.3 2.4a1 1 0 0 0 1.5-.87V9a1 1 0 0 0-1.5-.87L16 10.5z" />
    </svg>
  );
}
function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden>
      <path d="M9 3.5 7.7 5.5H4.5A2.5 2.5 0 0 0 2 8v10a2.5 2.5 0 0 0 2.5 2.5h15A2.5 2.5 0 0 0 22 18V8a2.5 2.5 0 0 0-2.5-2.5h-3.2L15 3.5H9z" />
      <circle cx="12" cy="13" r="4" fill="#EAE6DD" />
    </svg>
  );
}
