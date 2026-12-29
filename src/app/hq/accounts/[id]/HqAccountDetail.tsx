'use client';
/**
 * HQ-managed account detail — tabbed workspace (Profile / Shop / Feed /
 * Conversations / Status). Each tab speaks to the HQ API routes.
 */
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { HqAccountBundle } from '@/lib/hq/accounts/store';
import type { Message, ShopProfile } from '@/lib/types';
import { ShopBasicsEditor } from '@/components/shop/ShopBasicsEditor';
import {
  EMPTY_SHOP_PROFILE,
  migrateLegacyShopProfile,
} from '@/lib/shop/shop-profile-schema';

type Tab = 'profile' | 'shop' | 'feed' | 'conversations' | 'status';

export function HqAccountDetail({ bundle }: { bundle: HqAccountBundle }) {
  const [tab, setTab] = useState<Tab>('profile');
  const [state, setState] = useState<HqAccountBundle>(bundle);
  const refresh = useCallback(async () => {
    const r = await fetch(`/api/hq/accounts/${state.user.id}`, {
      cache: 'no-store',
    });
    if (r.ok) {
      const j = (await r.json()) as { bundle: HqAccountBundle };
      setState(j.bundle);
    }
  }, [state.user.id]);

  return (
    <section>
      <header style={{ marginBottom: 16 }}>
        <h1 style={{ fontSize: 20 }}>{state.user.displayName}</h1>
        <div style={{ color: '#9ca3af', fontSize: 13 }}>
          {state.user.nexId} · /{state.user.slug} ·{' '}
          {state.user.hqSuspendedAt ? (
            <span style={{ color: '#f87171' }}>
              suspended — {state.user.hqSuspensionReason ?? 'no reason recorded'}
            </span>
          ) : (
            <span style={{ color: '#34d399' }}>active</span>
          )}
        </div>
      </header>
      <nav style={{ display: 'flex', gap: 12, marginBottom: 16, fontSize: 13 }}>
        {(['profile', 'shop', 'feed', 'conversations', 'status'] as const).map(
          (t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                padding: '6px 10px',
                borderRadius: 6,
                background: tab === t ? '#1f2937' : 'transparent',
                color: tab === t ? '#f3f4f6' : '#9ca3af',
                border: '1px solid #1f2937',
                cursor: 'pointer',
              }}
            >
              {t}
            </button>
          ),
        )}
      </nav>
      {tab === 'profile' && <ProfileTab bundle={state} onChange={refresh} />}
      {tab === 'shop' && <ShopTab bundle={state} onChange={refresh} />}
      {tab === 'feed' && <FeedTab bundle={state} onChange={refresh} />}
      {tab === 'conversations' && (
        <ConversationsTab bundle={state} onChange={refresh} />
      )}
      {tab === 'status' && <StatusTab bundle={state} onChange={refresh} />}
    </section>
  );
}

// ───────────────────────────────── Profile ──────────────────────────────

function ProfileTab({
  bundle,
  onChange,
}: {
  bundle: HqAccountBundle;
  onChange: () => Promise<void>;
}) {
  const [displayName, setDisplayName] = useState(bundle.user.displayName);
  const [tagline, setTagline] = useState(bundle.user.tagline ?? '');
  const [occupation, setOccupation] = useState(bundle.user.occupation ?? '');
  const [about, setAbout] = useState(bundle.user.about ?? '');
  const [status, setStatus] = useState<string | null>(null);

  const save = async () => {
    setStatus('saving…');
    const res = await fetch(`/api/hq/accounts/${bundle.user.id}/profile`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        displayName,
        tagline: tagline || null,
        occupation: occupation || null,
        about: about || null,
      }),
    });
    if (res.ok) {
      setStatus('saved');
      await onChange();
    } else {
      setStatus(`error: ${res.status}`);
    }
  };

  const uploadAvatar = async (file: File) => {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
    setStatus('uploading avatar…');
    const res = await fetch(`/api/hq/accounts/${bundle.user.id}/avatar`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dataUrl }),
    });
    if (res.ok) {
      setStatus('avatar uploaded');
      await onChange();
    } else {
      setStatus(`avatar error: ${res.status}`);
    }
  };

  return (
    <div style={formGrid}>
      <label style={labelStyle}>
        Display name
        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} style={inputStyle} />
      </label>
      <label style={labelStyle}>
        Tagline
        <input value={tagline} onChange={(e) => setTagline(e.target.value)} style={inputStyle} />
      </label>
      <label style={labelStyle}>
        Occupation
        <input value={occupation} onChange={(e) => setOccupation(e.target.value)} style={inputStyle} />
      </label>
      <label style={labelStyle}>
        About
        <textarea value={about} onChange={(e) => setAbout(e.target.value)} rows={6} style={{ ...inputStyle, resize: 'vertical' }} />
      </label>
      <label style={labelStyle}>
        Avatar upload
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void uploadAvatar(f);
          }}
          style={{ marginTop: 4 }}
        />
      </label>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button onClick={save} style={primaryBtn}>Save profile</button>
        {status && <span style={{ color: '#9ca3af', alignSelf: 'center' }}>{status}</span>}
      </div>
    </div>
  );
}

// ───────────────────────────────── Shop ─────────────────────────────────

function ShopTab({
  bundle,
  onChange,
}: {
  bundle: HqAccountBundle;
  onChange: () => Promise<void>;
}) {
  // Shop-level basics (currency + delivery). Owner-sealed 2026-12-29.
  // Governs every subsequent product upload.
  //
  // Correction 1 (2026-12-29): existence comes from the authoritative
  // `bundle.user.shopProfile != null` check, NEVER from inspecting
  // field values. Correction 4: we migrate for display only — the next
  // HQ save is the only path that persists.
  const existingProfile = bundle.user.shopProfile ?? null;
  const isExistingProfile = existingProfile !== null;
  const initialProfile: ShopProfile = isExistingProfile
    ? migrateLegacyShopProfile(existingProfile)
    : { ...EMPTY_SHOP_PROFILE };
  const [basicsSaving, setBasicsSaving] = useState(false);
  const [basicsStatus, setBasicsStatus] = useState<string | null>(null);

  const saveBasics = async (next: ShopProfile) => {
    setBasicsSaving(true);
    setBasicsStatus('saving…');
    try {
      const res = await fetch(
        `/api/hq/shops/${bundle.user.id}/settings`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(next),
        },
      );
      if (res.ok) {
        setBasicsStatus('saved');
        await onChange();
      } else {
        setBasicsStatus(`error: ${res.status}`);
      }
    } catch {
      setBasicsStatus('error: network');
    } finally {
      setBasicsSaving(false);
    }
  };

  const toggle = async (id: string, published: boolean) => {
    await fetch(`/api/hq/shops/${bundle.user.id}/products/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ published }),
    });
    await onChange();
  };

  const remove = async (id: string) => {
    await fetch(`/api/hq/shops/${bundle.user.id}/products/${id}`, {
      method: 'DELETE',
    });
    await onChange();
  };

  return (
    <div>
      <ShopBasicsEditor
        value={initialProfile}
        isExistingProfile={isExistingProfile}
        onSubmit={saveBasics}
        saving={basicsSaving}
        status={basicsStatus}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <h3 style={{ fontSize: 16, margin: 0 }}>Products</h3>
        <Link
          href={`/hq/accounts/${bundle.user.id}/shop/new`}
          style={{
            background: '#f97316',
            color: '#ffffff',
            padding: '7px 14px',
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 600,
            textDecoration: 'none',
            boxShadow: '0 1px 3px rgba(249,115,22,0.3)',
          }}
        >
          + Add product (full editor) →
        </Link>
      </div>
      <p style={{ fontSize: 12, color: '#64748b', marginTop: 0, marginBottom: 12 }}>
        The full editor covers category/subcategory, images, variants, size chart,
        delivery, returns and promo fields — the same surface the seller uses.
      </p>
      <ul style={{ listStyle: 'none', padding: 0 }}>
        {bundle.products.map((p) => (
          <li key={p.id} style={rowStyle}>
            <div>
              <div style={{ color: '#f3f4f6' }}>{p.name}</div>
              <div style={{ fontSize: 12, color: '#6b7280' }}>
                {p.currency} {(p.priceMinor / 100).toFixed(2)} ·{' '}
                {p.softDeletedAt ? 'deleted' : p.published ? 'published' : 'draft'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {!p.softDeletedAt && (
                <button onClick={() => toggle(p.id, !p.published)} style={smallBtn}>
                  {p.published ? 'Unpublish' : 'Publish'}
                </button>
              )}
              {!p.softDeletedAt && (
                <button onClick={() => remove(p.id)} style={dangerBtn}>Delete</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ───────────────────────────────── Feed ─────────────────────────────────

function FeedTab({
  bundle,
  onChange,
}: {
  bundle: HqAccountBundle;
  onChange: () => Promise<void>;
}) {
  const [caption, setCaption] = useState('');
  const [kind, setKind] = useState<'video' | 'image' | 'text'>('text');
  const [audience, setAudience] = useState<'public' | 'contacts' | 'selected' | 'private'>('public');
  const [status, setStatus] = useState<string | null>(null);

  const create = async () => {
    setStatus('creating…');
    const res = await fetch(`/api/hq/creators/${bundle.user.id}/posts`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind, caption, audience }),
    });
    if (res.ok) {
      setCaption('');
      setStatus('created (draft)');
      await onChange();
    } else {
      setStatus(`error: ${res.status}`);
    }
  };

  const publish = async (id: string) => {
    await fetch(`/api/hq/posts/${id}/publish`, { method: 'POST' });
    await onChange();
  };

  const remove = async (id: string) => {
    await fetch(`/api/hq/posts/${id}`, { method: 'DELETE' });
    await onChange();
  };

  return (
    <div>
      <h3 style={{ fontSize: 16, marginBottom: 8 }}>Live feed posts</h3>
      <ul style={{ listStyle: 'none', padding: 0 }}>
        {bundle.posts.map((p) => (
          <li key={p.id} style={rowStyle}>
            <div>
              <div style={{ color: '#f3f4f6' }}>{p.caption ?? '(no caption)'}</div>
              <div style={{ fontSize: 12, color: '#6b7280' }}>
                {p.kind} · {p.lifecycle} · {p.audience}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {p.lifecycle === 'draft' && (
                <button onClick={() => publish(p.id)} style={smallBtn}>Publish</button>
              )}
              {p.lifecycle !== 'removed' && (
                <button onClick={() => remove(p.id)} style={dangerBtn}>Delete</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <h3 style={{ fontSize: 16, margin: '16px 0 8px' }}>Compose post</h3>
      <div style={formGrid}>
        <select value={kind} onChange={(e) => setKind(e.target.value as 'video' | 'image' | 'text')} style={inputStyle}>
          <option value="text">text</option>
          <option value="image">image</option>
          <option value="video">video</option>
        </select>
        <select value={audience} onChange={(e) => setAudience(e.target.value as 'public' | 'contacts' | 'selected' | 'private')} style={inputStyle}>
          <option value="public">public</option>
          <option value="contacts">contacts</option>
          <option value="selected">selected</option>
          <option value="private">private</option>
        </select>
        <textarea placeholder="Caption" value={caption} onChange={(e) => setCaption(e.target.value)} rows={3} style={{ ...inputStyle, resize: 'vertical' }} />
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button onClick={create} style={primaryBtn}>Create draft</button>
          {status && <span style={{ color: '#9ca3af', alignSelf: 'center' }}>{status}</span>}
        </div>
      </div>
    </div>
  );
}

// ───────────────────────────── Conversations ────────────────────────────

function ConversationsTab({
  bundle,
}: {
  bundle: HqAccountBundle;
  onChange: () => Promise<void>;
}) {
  const [activeConv, setActiveConv] = useState<string | null>(
    bundle.conversationSummaries[0]?.conversation.id ?? null,
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!activeConv) return;
    void (async () => {
      const res = await fetch(`/api/messages?conversationId=${activeConv}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const j = (await res.json()) as { messages?: Message[] };
        setMessages(j.messages ?? []);
      }
    })();
  }, [activeConv]);

  const send = async () => {
    if (!activeConv) return;
    setStatus('sending…');
    const res = await fetch(`/api/hq/conversations/${activeConv}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ senderUserId: bundle.user.id, body: draft }),
    });
    if (res.ok) {
      setDraft('');
      setStatus('sent');
      const j = (await res.json()) as { message: Message };
      setMessages((prev) => [...prev, j.message]);
    } else {
      setStatus(`error: ${res.status}`);
    }
  };

  const redact = async (id: string) => {
    const res = await fetch(`/api/hq/messages/${id}`, {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reason: 'hq redaction' }),
    });
    if (res.ok) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === id ? { ...m, deletedForEveryoneAt: new Date().toISOString() } : m,
        ),
      );
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 16 }}>
      <aside>
        <h3 style={{ fontSize: 14, color: '#9ca3af' }}>Conversations</h3>
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {bundle.conversationSummaries.map((s) => (
            <li key={s.conversation.id}>
              <button
                onClick={() => setActiveConv(s.conversation.id)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: 6,
                  background: activeConv === s.conversation.id ? '#1f2937' : 'transparent',
                  color: '#e5e7eb',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontSize: 12 }}>{s.conversation.id.slice(0, 12)}</div>
                <div style={{ fontSize: 11, color: '#6b7280' }}>
                  {s.unreadFromOther} unread
                </div>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <div>
        {activeConv ? (
          <>
            <ul style={{ listStyle: 'none', padding: 0, marginBottom: 12 }}>
              {messages.map((m) => (
                <li key={m.id} style={{ marginBottom: 8, padding: 8, background: '#111827', borderRadius: 6 }}>
                  <div style={{ fontSize: 11, color: '#6b7280' }}>
                    {m.senderUserId === bundle.user.id ? '[account]' : '[other]'} · {new Date(m.createdAt).toLocaleString()}
                  </div>
                  <div>{m.deletedForEveryoneAt ? <em style={{ color: '#6b7280' }}>Message deleted</em> : m.body}</div>
                  {m.senderUserId === bundle.user.id && !m.deletedForEveryoneAt && (
                    <button onClick={() => redact(m.id)} style={{ ...smallBtn, marginTop: 4 }}>
                      Redact
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                placeholder={`Reply as ${bundle.user.displayName}`}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                style={{ ...inputStyle, flex: 1 }}
              />
              <button onClick={send} style={primaryBtn}>Send</button>
            </div>
            {status && <div style={{ marginTop: 6, color: '#9ca3af' }}>{status}</div>}
          </>
        ) : (
          <div style={{ color: '#6b7280' }}>No conversations yet.</div>
        )}
      </div>
    </div>
  );
}

// ───────────────────────────────── Status ───────────────────────────────

function StatusTab({
  bundle,
  onChange,
}: {
  bundle: HqAccountBundle;
  onChange: () => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  const suspend = async () => {
    setStatus('suspending…');
    const res = await fetch(`/api/hq/accounts/${bundle.user.id}/suspend`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reason: reason || 'manual suspend' }),
    });
    if (res.ok) {
      setStatus('suspended');
      await onChange();
    } else {
      setStatus(`error: ${res.status}`);
    }
  };

  const restore = async () => {
    setStatus('restoring…');
    const res = await fetch(`/api/hq/accounts/${bundle.user.id}/restore`, {
      method: 'POST',
    });
    if (res.ok) {
      setStatus('restored');
      await onChange();
    } else {
      setStatus(`error: ${res.status}`);
    }
  };

  return (
    <div style={formGrid}>
      <div style={{ color: '#9ca3af', fontSize: 13 }}>
        State: {bundle.user.hqSuspendedAt ? 'suspended' : 'active'}
        {bundle.user.hqSuspendedAt && (
          <> · reason: {bundle.user.hqSuspensionReason ?? '—'}</>
        )}
      </div>
      <label style={labelStyle}>
        Reason (for suspend)
        <input value={reason} onChange={(e) => setReason(e.target.value)} style={inputStyle} />
      </label>
      <div style={{ display: 'flex', gap: 8 }}>
        {bundle.user.hqSuspendedAt ? (
          <button onClick={restore} style={primaryBtn}>Restore</button>
        ) : (
          <button onClick={suspend} style={dangerBtn}>Suspend</button>
        )}
        {status && <span style={{ color: '#9ca3af', alignSelf: 'center' }}>{status}</span>}
      </div>
    </div>
  );
}

// ───────────────────────────── shared styles ────────────────────────────

const formGrid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '1fr',
  gap: 10,
  maxWidth: 560,
};

const labelStyle: React.CSSProperties = {
  display: 'grid',
  gap: 4,
  fontSize: 13,
  color: '#9ca3af',
};

const inputStyle: React.CSSProperties = {
  background: '#0f172a',
  color: '#f3f4f6',
  border: '1px solid #1f2937',
  padding: '6px 8px',
  borderRadius: 4,
  fontSize: 14,
};

const primaryBtn: React.CSSProperties = {
  background: '#2563eb',
  color: 'white',
  border: 'none',
  padding: '6px 12px',
  borderRadius: 4,
  cursor: 'pointer',
};

const dangerBtn: React.CSSProperties = {
  background: '#b91c1c',
  color: 'white',
  border: 'none',
  padding: '4px 8px',
  borderRadius: 4,
  cursor: 'pointer',
  fontSize: 12,
};

const smallBtn: React.CSSProperties = {
  background: '#1f2937',
  color: '#e5e7eb',
  border: 'none',
  padding: '4px 8px',
  borderRadius: 4,
  cursor: 'pointer',
  fontSize: 12,
};

const rowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '8px 0',
  borderBottom: '1px solid #111827',
};
