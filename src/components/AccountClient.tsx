'use client';
/**
 * AccountClient — the account control centre (owner-sealed 2026-12-22).
 *
 * Nine sections:
 *   1. Account & identity        (hero, NEX ID, handle, state pill)
 *   2. Profile & visibility      (name, tagline, occupation, country,
 *                                 phone, about, socials, avatar,
 *                                 Public / Contacts / Hidden)
 *   3. Chat preferences          (link out to /settings/chat — device)
 *   4. Notifications             (link out to /settings/chat — device)
 *   5. My shop                   (Shop ON/OFF, Accept new enquiries)
 *   6. Status                    (Status ON/OFF)
 *   7. Language & region         (display currency, country via Profile)
 *   8. Privacy & security        (Hide online status, visibility recap)
 *   9. Account management        (Copy link, Preview profile, Delete)
 *
 * Shop and Status toggles are DELIBERATELY first-class, not buried.
 * Guests see a reduced surface — identity hero + Claim CTA + reset.
 *
 * Every mutator flows through the same PATCH /api/profile endpoint so
 * the server is always the authority. `saveFields()` performs an
 * optimistic update, then reconciles with the server echo.
 *
 * NOTE: shopEnabled / statusEnabled / acceptsEnquiries / profileVisibility
 * are accepted by the API today; the matching DB columns land when
 * migration 0009 is applied. Current behaviour is preserved by default.
 */
import Link from 'next/link';
import { useMemo, useState, useTransition } from 'react';
import type { NexUser, ProfileVisibility } from '@/lib/types';
import { COUNTRIES, findCountry, flagEmoji } from '@/lib/countries';
import { UserAvatar } from '@/lib/avatars';
import AvatarPicker from '@/components/AvatarPicker';
import {
  acceptsEnquiries as resolveAcceptsEnquiries,
  isShopEnabled,
  isStatusEnabled,
  profileVisibilityOf,
} from '@/lib/account/preferences';

interface Props {
  user: NexUser;
  publicOrigin?: string;
}

type SavableFields = {
  displayName?: string;
  country?: string | null;
  phone?: string | null;
  about?: string | null;
  tagline?: string | null;
  occupation?: string | null;
  hideOnline?: boolean;
  currencyPref?: NexUser['currencyPref'];
  shopEnabled?: boolean;
  statusEnabled?: boolean;
  acceptsEnquiries?: boolean;
  profileVisibility?: ProfileVisibility;
  socials?: NexUser['socials'];
};

export default function AccountClient({ user: initialUser, publicOrigin }: Props) {
  const [user, setUser] = useState<NexUser>(initialUser);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isGuest = user.state === 'guest';
  const isClaimed = user.state === 'claimed';

  function saveFields(patch: SavableFields, optimistic?: Partial<NexUser>) {
    setError(null);
    setNotice(null);
    // Optimistic — flip the visible control immediately so toggles feel
    // responsive. Server echo overwrites this.
    if (optimistic) setUser((prev) => ({ ...prev, ...optimistic }));
    startTransition(async () => {
      const r = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(patch),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({})) as { error?: string };
        setError(d.error ?? 'update_failed');
        // Roll back the optimistic flip by re-reading from the previous
        // user (we didn't store it; refetch would be cleaner, but the
        // simplest honest recovery is to reload the full record via a
        // follow-up GET — not wired here yet). Surface the error so the
        // user knows the control didn't take.
        return;
      }
      const data = await r.json() as { user: NexUser };
      setUser(data.user);
      setNotice('Saved.');
    });
  }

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

  return (
    <div className="flex flex-col gap-5" data-testid="account-centre">
      {/* 1. Account & identity */}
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
                    else setEditingProfile(true);
                  }}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center px-3 py-2 text-xs font-semibold text-brand-700 hover:text-brand-900"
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
            Claim to unlock shop, status, visibility controls and settings.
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
          {/* 2. Profile & visibility */}
          <Section
            title="Profile & visibility"
            description="What other NEX users see about you, and who can see it."
            testid="section-profile"
          >
            {editingProfile ? (
              <ProfileEditor
                user={user}
                onCancel={() => setEditingProfile(false)}
                onSaved={(u) => { setUser(u); setEditingProfile(false); setNotice('Saved.'); }}
              />
            ) : (
              <div className="flex flex-col gap-2">
                <ProfileSummaryRow label="Display name" value={user.displayName} />
                <ProfileSummaryRow label="Tagline" value={user.tagline ?? '—'} />
                <ProfileSummaryRow label="Occupation" value={user.occupation ?? '—'} />
                <ProfileSummaryRow
                  label="Country"
                  value={user.country ? `${flagEmoji(user.country)} ${findCountry(user.country)?.name ?? user.country}` : '—'}
                />
                <ProfileSummaryRow label="Phone" value={user.phone ?? '—'} />
                <ProfileSummaryRow label="About" value={user.about ?? '—'} />
                <button
                  type="button"
                  onClick={() => setEditingProfile(true)}
                  className="mt-2 rounded-xl bg-brand-500 text-white py-2.5 text-sm font-semibold hover:bg-brand-600"
                >
                  Edit profile
                </button>
              </div>
            )}

            <div className="mt-3 pt-3 border-t border-ink-100">
              <div className="text-sm font-semibold text-ink-900">Who can view my profile</div>
              <p className="mt-0.5 text-[12px] text-ink-500">
                Controls your public /{user.slug ?? '…'} page and whether you appear in public directories.
              </p>
              <div className="mt-2 flex flex-col gap-1.5">
                {(['public', 'contacts', 'hidden'] as const).map((v) => (
                  <VisibilityChoice
                    key={v}
                    value={v}
                    selected={profileVisibilityOf(user) === v}
                    disabled={isPending}
                    onClick={() => saveFields({ profileVisibility: v }, { profileVisibility: v })}
                  />
                ))}
              </div>
            </div>
          </Section>

          {/* 3. Chat preferences */}
          <Section
            title="Chat preferences"
            description="Bubble style, dense lists, and other chat-only choices."
            testid="section-chat"
          >
            <Link
              href="/settings/chat"
              className="inline-flex items-center justify-between rounded-lg border border-ink-200 px-3 py-2.5 text-sm text-ink-700 hover:bg-ink-50"
            >
              <span>Open chat preferences</span>
              <span aria-hidden>→</span>
            </Link>
            <p className="mt-2 text-[11px] text-ink-400">
              Device-only. These preferences stay on this device until cross-device sync is enabled.
            </p>
          </Section>

          {/* 4. Notifications */}
          <Section
            title="Notifications"
            description="Alerts, sounds, and message previews for this device."
            testid="section-notifications"
          >
            <Link
              href="/settings/chat"
              className="inline-flex items-center justify-between rounded-lg border border-ink-200 px-3 py-2.5 text-sm text-ink-700 hover:bg-ink-50"
            >
              <span>Open notification preferences</span>
              <span aria-hidden>→</span>
            </Link>
            <p className="mt-2 text-[11px] text-ink-400">
              Device-only. Browser permission prompts are deferred until the first notification is sent.
            </p>
          </Section>

          {/* 5. My shop — first-class Shop OFF */}
          <Section
            title="My shop"
            description="Turn your shop off to pause new listings and new enquiries. Existing conversations and your listings are preserved."
            testid="section-shop"
          >
            <PrefToggle
              label="Shop is on"
              offLabel="Shop is off — your public shop shows 'This shop is currently unavailable'."
              checked={isShopEnabled(user)}
              onChange={(next) => saveFields({ shopEnabled: next }, { shopEnabled: next })}
              disabled={isPending}
              testid="toggle-shop-enabled"
            />
            <PrefToggle
              label="Accept new enquiries"
              offLabel="New enquiries are blocked. Existing conversations continue."
              checked={resolveAcceptsEnquiries(user)}
              onChange={(next) => saveFields({ acceptsEnquiries: next }, { acceptsEnquiries: next })}
              disabled={isPending || !isShopEnabled(user)}
              testid="toggle-accepts-enquiries"
            />
          </Section>

          {/* 6. Status — first-class Status OFF */}
          <Section
            title="Status"
            description="Turn Status off to pause new posts. Your existing unexpired statuses are hidden from other users and restored when you turn it back on."
            testid="section-status"
          >
            <PrefToggle
              label="Status is on"
              offLabel="Status is off — your statuses are hidden from other users. You still see them yourself."
              checked={isStatusEnabled(user)}
              onChange={(next) => saveFields({ statusEnabled: next }, { statusEnabled: next })}
              disabled={isPending}
              testid="toggle-status-enabled"
            />
          </Section>

          {/* 7. Language & region */}
          <Section
            title="Language & region"
            description="Display currency for prices across NEX. Your country is set in the Profile section."
            testid="section-locale"
          >
            <label className="block">
              <span className="text-[11px] text-ink-400 font-semibold uppercase tracking-wide">Display currency</span>
              <select
                value={user.currencyPref}
                disabled={isPending}
                onChange={(e) => {
                  const v = e.target.value as NexUser['currencyPref'];
                  saveFields({ currencyPref: v }, { currencyPref: v });
                }}
                className="mt-1 w-full rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm"
              >
                <option value="GBP">GBP · British pound</option>
                <option value="USD">USD · US dollar</option>
                <option value="EUR">EUR · Euro</option>
                <option value="IDR">IDR · Indonesian rupiah</option>
              </select>
            </label>
          </Section>

          {/* 8. Privacy & security */}
          <Section
            title="Privacy & security"
            description="Fine-grained controls that complement your profile visibility."
            testid="section-privacy"
          >
            <PrefToggle
              label="Hide my online status"
              offLabel="Other users will not see when you were last active."
              checked={user.hideOnline}
              onChange={(next) => saveFields({ hideOnline: next }, { hideOnline: next })}
              disabled={isPending}
              testid="toggle-hide-online"
            />
            <p className="mt-1 text-[11px] text-ink-400">
              Read receipts and typing indicators are controlled in Chat preferences above.
            </p>
          </Section>

          {/* 9. Account management */}
          <Section
            title="Account management"
            description="Your public link, profile preview, and account deletion."
            testid="section-management"
          >
            <SecondaryActions user={user} publicOrigin={publicOrigin} />
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="mt-4 rounded-xl border border-ink-200 py-3 text-sm font-semibold text-off hover:bg-ink-50"
            >
              Delete account
            </button>
          </Section>

          {(notice || error) && (
            <div
              role="status"
              aria-live="polite"
              className={`text-[12px] ${error ? 'text-off' : 'text-ink-600'}`}
            >
              {error ? `Could not save: ${error}` : notice}
            </div>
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
// Section frame — a bordered card with heading, description, body.
// ---------------------------------------------------------------------------
function Section({
  title,
  description,
  children,
  testid,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  testid?: string;
}) {
  return (
    <section className="rounded-xl border border-ink-100 bg-white p-4" data-testid={testid}>
      <h2 className="text-sm font-semibold text-ink-900">{title}</h2>
      {description && <p className="mt-0.5 text-[12px] text-ink-500">{description}</p>}
      <div className="mt-3 flex flex-col gap-2">{children}</div>
    </section>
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
    <section className="rounded-2xl border border-ink-100 p-4 flex items-center gap-4" data-testid="section-identity">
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
          <div className="text-xs text-ink-400 mt-0.5 truncate">{user.slug}</div>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// One-line profile summary row.
// ---------------------------------------------------------------------------
function ProfileSummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-ink-500 shrink-0">{label}</span>
      <span className="text-ink-900 text-right break-words max-w-[65%]">{value}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Preference toggle — switch + supporting copy.
// ---------------------------------------------------------------------------
function PrefToggle({
  label,
  offLabel,
  checked,
  onChange,
  disabled,
  testid,
}: {
  label: string;
  offLabel?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  testid?: string;
}) {
  return (
    <div className="flex flex-col">
      <label className={`flex items-center justify-between gap-3 py-1 ${disabled ? 'opacity-60' : ''}`}>
        <span className="text-sm text-ink-900">{label}</span>
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={() => onChange(!checked)}
          aria-checked={checked}
          data-testid={testid}
          className="h-5 w-5 accent-brand-500"
        />
      </label>
      {offLabel && !checked && (
        <p className="text-[11px] text-ink-500">{offLabel}</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Visibility choice row — Public / Contacts / Hidden.
// ---------------------------------------------------------------------------
function VisibilityChoice({
  value,
  selected,
  disabled,
  onClick,
}: {
  value: ProfileVisibility;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const copy = value === 'public'
    ? { title: 'Public', desc: 'Anyone can view your profile and find you in public directories.' }
    : value === 'contacts'
      ? { title: 'Contacts only', desc: 'Only your accepted contacts can view your profile. You are hidden from public directories.' }
      : { title: 'Hidden', desc: 'Your profile page returns 404 to everyone except you. You are hidden from public directories.' };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      data-testid={`visibility-${value}`}
      className={`text-left rounded-lg border px-3 py-2.5 ${
        selected ? 'border-brand-500 bg-brand-50' : 'border-ink-200 bg-white hover:bg-ink-50'
      } ${disabled ? 'opacity-60' : ''}`}
    >
      <div className="text-sm font-semibold text-ink-900">{copy.title}</div>
      <div className="text-[11px] text-ink-500">{copy.desc}</div>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Secondary actions: copy link, preview profile.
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
// Profile editor — expanded with tagline + occupation.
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
  const [tagline, setTagline] = useState(user.tagline ?? '');
  const [occupation, setOccupation] = useState(user.occupation ?? '');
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
          tagline: tagline.trim() === '' ? null : tagline.trim(),
          occupation: occupation.trim() === '' ? null : occupation.trim(),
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
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-xl border border-ink-100 p-3 bg-ink-50/40">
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

      <Field label="Tagline">
        <IconInput icon={<TextIcon />}>
          <input
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            maxLength={120}
            className="fi"
            placeholder="One line about who you are"
          />
        </IconInput>
      </Field>

      <Field label="Occupation">
        <IconInput icon={<TextIcon />}>
          <input
            value={occupation}
            onChange={(e) => setOccupation(e.target.value)}
            maxLength={120}
            className="fi"
            placeholder="Job title or studio name"
          />
        </IconInput>
      </Field>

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

      <div className="rounded-xl border border-ink-100 bg-white p-3 flex flex-col gap-2">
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[11px] text-ink-400 font-semibold uppercase tracking-wide">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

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
// Inline SVG icons.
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
// Deletion confirmation.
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
