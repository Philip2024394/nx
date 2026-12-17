'use client';
/**
 * AccountClient — "Your account" container body.
 *
 * Renders the professional profile summary (identity hero + missing
 * profile fields + primary actions) for both CLAIMED and GUEST users.
 * The two states share one visual frame; wording and available actions
 * diverge:
 *   - Guest  → prominent "Claim my NEX ID" CTA, soft "Reset my NEX
 *              Guest ID" below.
 *   - Claimed → Update profile (inline editor), Copy my NEX link,
 *               Preview my profile, Delete account.
 *
 * Deletion is gated by a confirmation modal that states, honestly,
 * that backups and other people's conversation copies are not
 * individually reached.
 */
import Link from 'next/link';
import { useMemo, useState, useTransition } from 'react';
import type { NexUser } from '@/lib/types';
import { COUNTRIES, findCountry, flagEmoji } from '@/lib/countries';
import { UserAvatar } from '@/lib/avatars';
import AvatarPicker from '@/components/AvatarPicker';

interface Props {
  user: NexUser;
  publicOrigin?: string; // optional, used to render the share link
}

export default function AccountClient({ user: initialUser, publicOrigin }: Props) {
  const [user, setUser] = useState<NexUser>(initialUser);
  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);

  const missing = useMemo(() => {
    const m: string[] = [];
    if (!user.displayName || user.displayName === 'NEX Guest') m.push('Display name');
    if (!user.slug && user.state === 'guest') m.push('Claim your NEX URL');
    if (!user.country) m.push('Country');
    if (!user.phone) m.push('Phone');
    if (!user.about) m.push('About you');
    if (!user.profileImage) m.push('Profile picture');
    return m;
  }, [user]);

  const isGuest = user.state === 'guest';
  const isClaimed = user.state === 'claimed';

  return (
    <div className="flex flex-col gap-5">
      <IdentityHero
        user={user}
        onChangeAvatar={isClaimed ? () => setAvatarOpen(true) : undefined}
      />

      {missing.length > 0 && (
        <section className="rounded-xl border border-ink-100 bg-ink-50 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-400">Complete your profile</h2>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm text-ink-700">
            {missing.map((label) => (
              <li key={label} className="flex items-center justify-between">
                <span>{label}</span>
                <button
                  type="button"
                  onClick={() => {
                    if (isGuest) { window.location.href = '/claim'; return; }
                    if (label === 'Profile picture') setAvatarOpen(true);
                    else setEditing(true);
                  }}
                  className="text-xs font-semibold text-brand-500 hover:text-brand-600"
                >
                  Add
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {isGuest && (
        <section className="flex flex-col gap-3">
          <Link
            href="/claim"
            className="rounded-xl bg-brand-500 text-white text-center py-3 font-semibold shadow-[0_4px_12px_rgba(255,114,0,0.35)] hover:bg-brand-600"
          >
            Claim my NEX ID
          </Link>
          <p className="text-[11px] text-ink-400 text-center">
            Secure your identity, keep your conversations, and personalise your profile.
          </p>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="mt-4 rounded-xl border border-ink-200 py-3 font-medium text-ink-700 hover:bg-ink-50"
          >
            Reset my NEX Guest ID
          </button>
        </section>
      )}

      {isClaimed && (
        <>
          {editing ? (
            <ProfileEditor
              user={user}
              onCancel={() => setEditing(false)}
              onSaved={(u) => { setUser(u); setEditing(false); }}
            />
          ) : (
            <section className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="rounded-xl bg-brand-500 text-white py-3 font-semibold shadow-[0_4px_12px_rgba(255,114,0,0.35)] hover:bg-brand-600"
              >
                Update profile
              </button>
              <SecondaryActions user={user} publicOrigin={publicOrigin} />
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="mt-6 rounded-xl border border-ink-200 py-3 text-sm font-semibold text-off hover:bg-ink-50"
              >
                Delete account
              </button>
            </section>
          )}
        </>
      )}

      {deleteOpen && (
        <DeleteAccountDialog
          mode={isGuest ? 'guest' : 'claimed'}
          onClose={() => setDeleteOpen(false)}
        />
      )}

      {avatarOpen && (
        <AvatarPicker
          user={user}
          onClose={() => setAvatarOpen(false)}
          onSaved={(u) => { setUser(u); setAvatarOpen(false); }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Identity hero — avatar + NEX id + handle
// ---------------------------------------------------------------------------
function IdentityHero({
  user,
  onChangeAvatar,
}: {
  user: NexUser;
  onChangeAvatar?: () => void;
}) {
  const statePill = user.state === 'claimed' ? 'Claimed' : user.state === 'guest' ? 'NEX Guest' : 'Deleted';
  const pillTone = user.state === 'claimed'
    ? 'bg-brand-500/10 text-brand-600 border-brand-500/20'
    : 'bg-ink-100 text-ink-700 border-ink-200';

  return (
    <section className="rounded-2xl border border-ink-100 p-4 flex items-center gap-4">
      <div className="relative shrink-0">
        <UserAvatar
          profileImage={user.profileImage}
          displayName={user.displayName}
          size={64}
        />
        {onChangeAvatar && (
          <button
            type="button"
            onClick={onChangeAvatar}
            aria-label="Change avatar"
            className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-brand-500 text-white grid place-items-center shadow-md hover:bg-brand-600"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
            </svg>
          </button>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-ink-700 truncate">{user.displayName || 'NEX Guest'}</span>
          <span className={`text-[10px] font-semibold uppercase tracking-wide border rounded-full px-2 py-0.5 ${pillTone}`}>
            {statePill}
          </span>
        </div>
        <div className="font-mono text-xs text-ink-400 mt-1 truncate">{user.nexId}</div>
        {user.slug && (
          <div className="text-xs text-ink-400 mt-0.5 truncate">@{user.slug}</div>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Secondary actions: copy link, preview profile. Only wired where the
// underlying functionality exists today (claimed users with a slug).
// ---------------------------------------------------------------------------
function SecondaryActions({ user, publicOrigin }: { user: NexUser; publicOrigin?: string }) {
  const [copied, setCopied] = useState(false);
  if (!user.slug) return null;
  const origin = publicOrigin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  const url = `${origin}/${user.slug}`;

  function copy() {
    navigator.clipboard?.writeText(url).then(
      () => { setCopied(true); setTimeout(() => setCopied(false), 1400); },
      () => { /* no-op */ },
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2 mt-1">
      <button
        type="button"
        onClick={copy}
        className="rounded-xl border border-ink-200 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50"
      >
        {copied ? 'Link copied' : 'Copy my NEX link'}
      </button>
      <Link
        href={`/${user.slug}`}
        className="rounded-xl border border-ink-200 py-2.5 text-sm font-semibold text-center text-ink-700 hover:bg-ink-50"
      >
        Preview my profile
      </Link>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inline editor — reuses the claim-form field set minus slug.
// NEX ID and slug are intentionally non-editable here (handle changes
// are a separately authorised flow).
// ---------------------------------------------------------------------------
function ProfileEditor({
  user,
  onCancel,
  onSaved,
}: {
  user: NexUser;
  onCancel: () => void;
  onSaved: (u: NexUser) => void;
}) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [country, setCountry] = useState(user.country ?? '');
  const [phone, setPhone] = useState(user.phone ?? '');
  const [about, setAbout] = useState(user.about ?? '');
  const [instagram, setInstagram] = useState(user.socials?.instagram ?? '');
  const [tiktok, setTiktok] = useState(user.socials?.tiktok ?? '');
  const [xUrl, setXUrl] = useState(user.socials?.x ?? '');
  const [facebook, setFacebook] = useState(user.socials?.facebook ?? '');
  const [youtube, setYoutube] = useState(user.socials?.youtube ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectedCountry = findCountry(country);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const r = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          displayName,
          country: country.trim() === '' ? null : country.trim().toUpperCase(),
          phone: phone.trim() === '' ? null : phone.trim(),
          about: about.trim() === '' ? null : about,
          socials: {
            instagram: instagram.trim() === '' ? null : instagram.trim(),
            tiktok:    tiktok.trim() === '' ? null : tiktok.trim(),
            x:         xUrl.trim() === '' ? null : xUrl.trim(),
            facebook:  facebook.trim() === '' ? null : facebook.trim(),
            youtube:   youtube.trim() === '' ? null : youtube.trim(),
          },
        }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({})) as { error?: string };
        setError(d.error ?? 'update_failed');
        return;
      }
      const data = await r.json() as { user: NexUser };
      onSaved(data.user);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl border border-ink-100 p-4">
      <h2 className="text-sm font-semibold text-ink-700">Update profile</h2>
      <p className="text-[11px] text-ink-400">Your NEX ID and NEX URL are locked once claimed.</p>

      <Field label="Display name">
        <IconInput icon={<UserIcon />}>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
            minLength={1}
            maxLength={80}
            className="fi"
            placeholder="Your name"
          />
        </IconInput>
      </Field>

      {/* Country + phone share one row. The dial-code prefix on the
          phone input is derived from the selected country — so the user
          never has to type it, and changing country never mutates what
          they already typed. */}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Country">
          <IconInput icon={<GlobeIcon />}>
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="fi fi-select"
            >
              <option value="">Select…</option>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {flagEmoji(c.code)}  {c.name}
                </option>
              ))}
            </select>
          </IconInput>
        </Field>
        <Field label="Phone">
          <IconInput icon={<PhoneIcon />}>
            <span className="fi-prefix" aria-hidden>
              {selectedCountry ? selectedCountry.dial : '+––'}
            </span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={32}
              className="fi fi-with-prefix"
              placeholder={selectedCountry ? '7700 900123' : 'Select country first'}
              inputMode="tel"
              disabled={!selectedCountry}
            />
          </IconInput>
        </Field>
      </div>

      <Field label="About">
        <IconInput icon={<TextIcon />} align="top">
          <textarea
            value={about}
            onChange={(e) => setAbout(e.target.value)}
            maxLength={500}
            rows={3}
            className="fi"
            placeholder="Tell people what you make, sell, or do."
          />
        </IconInput>
      </Field>

      {/* Social links — all optional. Each slot is a full URL that opens
          in a new tab from the public profile. Leave blank to hide. */}
      <div className="rounded-xl border border-ink-100 bg-ink-50/40 p-3 flex flex-col gap-2">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Social links (optional)</div>
        <p className="text-[11px] text-ink-400 -mt-1">Paste the full URL for each. Blank slots stay hidden.</p>
        <SocialField label="Instagram" value={instagram} onChange={setInstagram} placeholder="https://instagram.com/your-handle" glyph={<InstagramIcon />} />
        <SocialField label="TikTok"    value={tiktok}    onChange={setTiktok}    placeholder="https://tiktok.com/@your-handle"   glyph={<TikTokIcon />} />
        <SocialField label="X"         value={xUrl}      onChange={setXUrl}      placeholder="https://x.com/your-handle"         glyph={<XIcon />} />
        <SocialField label="Facebook"  value={facebook}  onChange={setFacebook}  placeholder="https://facebook.com/your-page"    glyph={<FacebookIcon />} />
        <SocialField label="YouTube"   value={youtube}   onChange={setYoutube}   placeholder="https://youtube.com/@your-channel" glyph={<YouTubeIcon />} />
      </div>

      {error && <div className="text-xs text-off">Could not save: {error}</div>}

      <div className="flex gap-2 mt-1">
        <button type="submit" disabled={isPending} className="flex-1 rounded-xl bg-brand-500 text-white py-2.5 text-sm font-semibold disabled:opacity-40 hover:bg-brand-600">
          {isPending ? 'Saving…' : 'Save changes'}
        </button>
        <button type="button" onClick={onCancel} className="rounded-xl border border-ink-200 px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50">
          Cancel
        </button>
      </div>

      <style>{`
        .fi {
          border: none;
          outline: none;
          background: transparent;
          font-size: .95rem;
          width: 100%;
          padding: .5rem 0;
          color: #1F2430;
        }
        .fi::placeholder { color: #9AA0AE; }
        .fi-select { appearance: none; padding-right: 1.2rem; cursor: pointer; }
        .fi-with-prefix { padding-left: .35rem; }
        .fi-prefix {
          font-size: .9rem;
          color: #6B7280;
          font-variant-numeric: tabular-nums;
          margin-right: .1rem;
          white-space: nowrap;
        }
      `}</style>
    </form>
  );
}

/**
 * Field frame — small uppercase label above the input row.
 */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[11px] text-ink-400 font-semibold uppercase tracking-wide">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

/**
 * Input chrome — bordered pill that groups a leading icon with one or
 * more interactive children (input, select, prefix + input). Focus ring
 * is handled by the :focus-within on the outer frame so the chrome
 * reacts whether the user tabs into the input, the select, or (in the
 * phone case) the trailing input after the prefix.
 */
function IconInput({
  icon,
  children,
  align = 'center',
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  align?: 'center' | 'top';
}) {
  return (
    <div
      className={`flex gap-2 px-3 rounded-xl border border-ink-200 bg-white focus-within:border-brand-500 ${
        align === 'top' ? 'items-start pt-2.5' : 'items-center'
      }`}
    >
      <span className="text-ink-400 shrink-0">{icon}</span>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inline SVG icons. 16px, currentColor — inherit from the container.
// No icon library dependency.
// ---------------------------------------------------------------------------
function UserIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}
function GlobeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" />
    </svg>
  );
}
function PhoneIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.92V21a1 1 0 0 1-1.11 1 19.86 19.86 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.86 19.86 0 0 1 3.19 4.11 1 1 0 0 1 4.18 3h4.09a1 1 0 0 1 1 .75 12.18 12.18 0 0 0 .66 2.65 1 1 0 0 1-.23 1L8.09 8.91a16 16 0 0 0 6 6l1.51-1.51a1 1 0 0 1 1-.23 12.18 12.18 0 0 0 2.65.66 1 1 0 0 1 .75 1z" />
    </svg>
  );
}
function TextIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16M4 12h10M4 17h16" />
    </svg>
  );
}

/**
 * SocialField — one URL input row inside the "Social links" group.
 * No URL validation here; the server quietly drops malformed values so
 * users can paste without being punished by the UI.
 */
function SocialField({
  label,
  value,
  onChange,
  placeholder,
  glyph,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  glyph: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="sr-only">{label}</span>
      <IconInput icon={glyph}>
        <input
          type="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          maxLength={300}
          className="fi"
          autoComplete="off"
          spellCheck={false}
        />
      </IconInput>
    </label>
  );
}

function InstagramIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}
function TikTokIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M14.5 2h2.6c.2 1.7 1 3 2.4 3.9.8.5 1.7.8 2.5.9v2.7c-1.9-.1-3.5-.7-4.9-1.8v7.1a5.9 5.9 0 1 1-5.9-5.9c.4 0 .8 0 1.2.1v2.9a3 3 0 1 0 2 2.8V2z" />
    </svg>
  );
}
function XIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zM17.084 19.77h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}
function FacebookIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13.5 22v-8h2.7l.4-3.1h-3.1V8.9c0-.9.3-1.5 1.6-1.5h1.7V4.7c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V11H7.5v3.1h2.6V22h3.4z" />
    </svg>
  );
}
function YouTubeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.1 5 12 5 12 5s-6.1 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8C5.9 19 12 19 12 19s6.1 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15.2V8.8l5.5 3.2z" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Deletion confirmation. Two tones:
//   - 'claimed' — "Delete your NEX account?"
//   - 'guest'   — "Reset your NEX Guest ID?"
// Both share the same cascade behind the scenes.
// ---------------------------------------------------------------------------
function DeleteAccountDialog({
  mode,
  onClose,
}: {
  mode: 'claimed' | 'guest';
  onClose: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const heading = mode === 'claimed' ? 'Delete your NEX account?' : 'Reset your NEX Guest ID?';
  const body = mode === 'claimed'
    ? 'Are you sure you want to permanently delete your account? This action cannot be undone. Your NEX account and identity will be deleted. Other people may still see past conversations with you — your name will appear as "Deleted account" in those conversations. Deleted accounts cannot be restored.'
    : 'Are you sure you want to reset your NEX Guest ID? This action cannot be undone. Your current NEX Guest ID cannot be recovered. Any people you have chatted with will see "Deleted account" in their history.';
  const confirmLabel = mode === 'claimed' ? 'Delete' : 'Reset';

  function confirmDelete() {
    setError(null);
    startTransition(async () => {
      const r = await fetch('/api/account', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ confirm: true }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({})) as { error?: string };
        setError(d.error ?? 'delete_failed');
        return;
      }
      // Cookie cleared by the response. Hard redirect so middleware
      // mints a fresh guest sid for the next page load.
      window.location.href = '/';
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={heading}
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 px-4"
      onClick={(e) => { if (e.target === e.currentTarget && !isPending) onClose(); }}
    >
      <div className="max-w-sm w-full bg-white rounded-2xl shadow-soft p-5">
        <h2 className="text-base font-bold text-ink-700">{heading}</h2>
        <p className="mt-2 text-sm text-ink-700 leading-relaxed">{body}</p>
        <p className="mt-2 text-[11px] text-ink-400">
          Note: operational backups and legally retained records may have separate retention periods and are not individually reached by this action.
        </p>
        {error && <div className="mt-2 text-xs text-off">Could not complete: {error}</div>}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="rounded-xl border border-ink-200 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmDelete}
            disabled={isPending}
            className="rounded-xl bg-off text-white py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-40"
          >
            {isPending ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
