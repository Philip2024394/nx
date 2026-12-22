'use client';
/**
 * AccountDetailsClient — editable profile form for claimed users.
 *
 * Moved out of AccountClient when Settings became a navigation hub
 * (owner directive 2026-12-22). The semantics and the API contract
 * (PATCH /api/profile) are preserved verbatim; only the location of
 * the UI has changed.
 *
 * Owns:
 *   - Identity hero with avatar-change button
 *   - "Complete your profile" nudge list (same fields it used to track)
 *   - Inline profile editor (name, tagline, occupation, country, phone,
 *     about, socials)
 *   - Avatar picker modal
 *
 * Does NOT own visibility, Shop toggles, Status toggle, currency, or
 * hide-online — those live on their own destination pages so the
 * Settings hub can route to each independently.
 */
import { useMemo, useState, useTransition } from 'react';
import type { NexUser } from '@/lib/types';
import { COUNTRIES, findCountry, flagEmoji } from '@/lib/countries';
import { UserAvatar } from '@/lib/avatars';
import AvatarPicker from '@/components/AvatarPicker';

interface Props {
  user: NexUser;
}

export default function AccountDetailsClient({ user: initialUser }: Props) {
  const [user, setUser] = useState<NexUser>(initialUser);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const missing = useMemo(() => {
    const m: string[] = [];
    if (!user.displayName || user.displayName === 'NEX Guest') m.push('Display name');
    if (!user.country) m.push('Country');
    if (!user.phone) m.push('Phone');
    if (!user.about) m.push('About you');
    if (!user.profileImage) m.push('Profile picture');
    return m;
  }, [user]);

  return (
    <div className="flex flex-col gap-5" data-testid="account-details">
      <IdentityHero user={user} onChangeAvatar={() => setAvatarOpen(true)} />

      {missing.length > 0 && !editing && (
        <section className="rounded-xl border border-ink-100 bg-ink-50 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-400">Complete your profile</h2>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm text-ink-700">
            {missing.map((label) => (
              <li key={label} className="flex items-center justify-between">
                <span>{label}</span>
                <button
                  type="button"
                  onClick={() => {
                    if (label === 'Profile picture') setAvatarOpen(true);
                    else setEditing(true);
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

      <section className="rounded-xl border border-ink-100 bg-white p-4">
        <h2 className="text-sm font-semibold text-ink-900">Profile</h2>
        <p className="mt-0.5 text-[12px] text-ink-500">
          What other NEX users see about you.
        </p>
        <div className="mt-3">
          {editing ? (
            <ProfileEditor
              user={user}
              onCancel={() => setEditing(false)}
              onSaved={(u) => { setUser(u); setEditing(false); setNotice('Saved.'); }}
            />
          ) : (
            <div className="flex flex-col gap-2">
              <SummaryRow label="Display name" value={user.displayName} />
              <SummaryRow label="Tagline" value={user.tagline ?? '—'} />
              <SummaryRow label="Occupation" value={user.occupation ?? '—'} />
              <SummaryRow
                label="Country"
                value={user.country ? `${flagEmoji(user.country)} ${findCountry(user.country)?.name ?? user.country}` : '—'}
              />
              <SummaryRow label="Phone" value={user.phone ?? '—'} />
              <SummaryRow label="About" value={user.about ?? '—'} />
              <button
                type="button"
                onClick={() => setEditing(true)}
                data-testid="edit-profile"
                className="mt-2 rounded-xl bg-brand-500 text-white py-2.5 text-sm font-semibold hover:bg-brand-600"
              >
                Edit profile
              </button>
            </div>
          )}
        </div>
      </section>

      {notice && (
        <div role="status" aria-live="polite" className="text-[12px] text-ink-600">
          {notice}
        </div>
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

function IdentityHero({ user, onChangeAvatar }: { user: NexUser; onChangeAvatar: () => void }) {
  return (
    <section className="rounded-2xl border border-ink-100 p-4 flex items-center gap-4">
      <div className="relative shrink-0">
        <UserAvatar profileImage={user.profileImage} displayName={user.displayName} size={64} />
        <button
          type="button"
          onClick={onChangeAvatar}
          aria-label="Change avatar"
          className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-brand-500 text-white grid place-items-center shadow-md hover:bg-brand-600"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
          </svg>
        </button>
      </div>
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-ink-700 truncate">{user.displayName || 'NEX Guest'}</div>
        <div className="font-mono text-xs text-ink-400 mt-1 truncate">{user.nexId}</div>
        {user.slug && <div className="text-xs text-ink-400 mt-0.5 truncate">{user.slug}</div>}
      </div>
    </section>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-ink-500 shrink-0">{label}</span>
      <span className="text-ink-900 text-right break-words max-w-[65%]">{value}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ProfileEditor — identical surface area to the editor that used to live
// in AccountClient. Fields, validation, and the PATCH body match the
// server-side Zod schema in src/app/api/profile/route.ts.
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
            tiktok:    tiktok.trim()    === '' ? null : tiktok.trim(),
            x:         xUrl.trim()      === '' ? null : xUrl.trim(),
            facebook:  facebook.trim()  === '' ? null : facebook.trim(),
            youtube:   youtube.trim()   === '' ? null : youtube.trim(),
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
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          required
          minLength={1}
          maxLength={80}
          className="w-full rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm"
          placeholder="Your name"
        />
      </Field>

      <Field label="Tagline">
        <input
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          maxLength={120}
          className="w-full rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm"
          placeholder="One line about who you are"
        />
      </Field>

      <Field label="Occupation">
        <input
          value={occupation}
          onChange={(e) => setOccupation(e.target.value)}
          maxLength={120}
          className="w-full rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm"
          placeholder="Job title or studio name"
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Country">
          <select
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="w-full rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm"
          >
            <option value="">Select…</option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {flagEmoji(c.code)}  {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Phone">
          <div className="flex items-center gap-2 rounded-xl border border-ink-200 bg-white px-3 py-2.5">
            <span className="text-xs text-ink-500 shrink-0">
              {selectedCountry ? selectedCountry.dial : '+––'}
            </span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={32}
              className="w-full bg-transparent text-sm outline-none"
              placeholder={selectedCountry ? '7700 900123' : 'Select country first'}
              inputMode="tel"
              disabled={!selectedCountry}
            />
          </div>
        </Field>
      </div>

      <Field label="About">
        <textarea
          value={about}
          onChange={(e) => setAbout(e.target.value)}
          maxLength={500}
          rows={3}
          className="w-full rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm"
          placeholder="Tell people what you make, sell, or do."
        />
      </Field>

      <div className="rounded-xl border border-ink-100 bg-white p-3 flex flex-col gap-2">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Social links (optional)</div>
        <p className="text-[11px] text-ink-400 -mt-1">Paste the full URL for each. Blank slots stay hidden.</p>
        <SocialField label="Instagram" value={instagram} onChange={setInstagram} placeholder="https://instagram.com/your-handle" />
        <SocialField label="TikTok"    value={tiktok}    onChange={setTiktok}    placeholder="https://tiktok.com/@your-handle" />
        <SocialField label="X"         value={xUrl}      onChange={setXUrl}      placeholder="https://x.com/your-handle" />
        <SocialField label="Facebook"  value={facebook}  onChange={setFacebook}  placeholder="https://facebook.com/your-page" />
        <SocialField label="YouTube"   value={youtube}   onChange={setYoutube}   placeholder="https://youtube.com/@your-channel" />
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

function SocialField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="block">
      <span className="sr-only">{label}</span>
      <input
        type="url"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={300}
        className="w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm"
        autoComplete="off"
        spellCheck={false}
      />
    </label>
  );
}
