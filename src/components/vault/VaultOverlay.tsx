/**
 * VaultOverlay — the private media Vault UI.
 *
 * Mounted inside the chassis-contained MenuPage overlay when
 * `which === 'vault'`. Self-contained: owns its own loading state,
 * PIN setup / unlock / grid branching, save-request handling, and
 * entitlement rendering.
 *
 * Why one file: the Vault's branches share enough state (session,
 * entitlement, inflight requests) that splitting them into four files
 * would force a context provider or prop drilling. One cohesive
 * component with inline sub-components reads as one flow.
 *
 * Boundary note: this component never calls Supabase directly. It
 * talks to `/api/vault/*` JSON endpoints, which are the only code
 * paths authorised to touch service-role credentials.
 */
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { VaultEntitlementView, VaultItem, VaultSession } from '@/lib/vault/types';
import { onVaultSaveRequest, type VaultSaveRequestDetail } from '@/lib/vault/long-press';

type Phase =
  | { kind: 'loading' }
  | { kind: 'setup' }
  | { kind: 'unlock' }
  | { kind: 'cooldown'; until: string; attempts: number }
  | { kind: 'grid' }
  | { kind: 'error'; message: string };

export default function VaultOverlay() {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [entitlement, setEntitlement] = useState<VaultEntitlementView | null>(null);
  const [items, setItems] = useState<VaultItem[]>([]);
  const [pendingSave, setPendingSave] = useState<VaultSaveRequestDetail | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [showRecovery, setShowRecovery] = useState(false);

  // Fetch session + entitlement on mount. Both are cheap reads, but we
  // bound them with a 10-second timeout via AbortController so a wedged
  // server cannot leave the user staring at "Loading vault…" forever.
  // On timeout or network failure we surface an error phase with a
  // "Try again" button rather than silently retrying — the user needs
  // to know the request failed.
  const refreshSession = useCallback(async () => {
    setPhase({ kind: 'loading' });
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 10_000);
    try {
      const [sRes, eRes] = await Promise.all([
        fetch('/api/vault/pin/status', { credentials: 'same-origin', signal: ac.signal }),
        fetch('/api/vault/entitlement', { credentials: 'same-origin', signal: ac.signal }),
      ]);
      if (!sRes.ok) throw new Error(`status_${sRes.status}`);
      const session = (await sRes.json()) as VaultSession;
      if (eRes.ok) {
        const ent = (await eRes.json()) as { entitlement: VaultEntitlementView };
        setEntitlement(ent.entitlement);
      }
      if (!session.hasPin) {
        setPhase({ kind: 'setup' });
      } else if (session.unlock.status === 'cooldown') {
        setPhase({ kind: 'cooldown', until: session.unlock.until, attempts: session.unlock.attempts });
      } else if (session.unlock.status === 'unlocked') {
        setPhase({ kind: 'grid' });
      } else {
        setPhase({ kind: 'unlock' });
      }
    } catch (e: unknown) {
      const message =
        e instanceof DOMException && e.name === 'AbortError'
          ? 'timeout'
          : e instanceof Error
            ? e.message
            : 'load_failed';
      setPhase({ kind: 'error', message });
    } finally {
      clearTimeout(timer);
    }
  }, []);

  useEffect(() => { void refreshSession(); }, [refreshSession]);

  // Save-request listener. If the Vault is open at long-press time, we
  // can present the confirm modal immediately. If the Vault is locked,
  // the request is queued and shown after unlock succeeds.
  useEffect(() => {
    return onVaultSaveRequest((detail) => setPendingSave(detail));
  }, []);

  // Fetch items when we enter the grid phase.
  const refreshItems = useCallback(async () => {
    const res = await fetch('/api/vault/items', { credentials: 'same-origin' });
    if (res.ok) {
      const body = await res.json() as { items: VaultItem[]; entitlement: VaultEntitlementView };
      setItems(body.items);
      setEntitlement(body.entitlement);
    } else if (res.status === 423) {
      setPhase({ kind: 'unlock' });
    }
  }, []);

  useEffect(() => {
    if (phase.kind === 'grid') void refreshItems();
  }, [phase.kind, refreshItems]);

  // Branch renderers ----------------------------------------------------
  if (phase.kind === 'loading') {
    return <CenterMessage>Loading vault…</CenterMessage>;
  }
  if (phase.kind === 'error') {
    const friendly =
      phase.message === 'timeout'
        ? "The vault didn't respond in time."
        : 'We could not load the vault just now.';
    return (
      <div className="h-full grid place-items-center p-6 text-center">
        <div className="flex flex-col items-center gap-3 max-w-sm">
          <div className="text-sm text-ink-800">{friendly}</div>
          <div className="text-xs text-ink-600">Check your connection, then try again.</div>
          <button
            type="button"
            onClick={() => { void refreshSession(); }}
            className="mt-1 rounded-md bg-ink-900 text-white px-3 py-2 text-sm font-semibold"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full relative">
      <VaultHeader entitlement={entitlement} />
      {phase.kind === 'setup' && (
        <VaultPinSetup
          onDone={(code) => {
            setRecoveryCode(code);
            setShowRecovery(true);
            setPhase({ kind: 'grid' });
          }}
        />
      )}
      {phase.kind === 'unlock' && (
        <VaultPinUnlock
          onUnlocked={() => setPhase({ kind: 'grid' })}
          onCooldown={(until, attempts) => setPhase({ kind: 'cooldown', until, attempts })}
          onRecover={async (code, newPin) => {
            const res = await fetch('/api/vault/pin/recovery', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              credentials: 'same-origin',
              body: JSON.stringify({ recoveryCode: code, newPin }),
            });
            if (res.ok) {
              const body = await res.json() as { recoveryCode: string };
              setRecoveryCode(body.recoveryCode);
              setShowRecovery(true);
              setPhase({ kind: 'grid' });
              return { ok: true as const };
            }
            const body = await res.json().catch(() => ({ error: 'unknown' }));
            return { ok: false as const, error: body.error ?? 'unknown' };
          }}
        />
      )}
      {phase.kind === 'cooldown' && (
        <VaultCooldown
          until={phase.until}
          attempts={phase.attempts}
          onExpired={() => setPhase({ kind: 'unlock' })}
        />
      )}
      {phase.kind === 'grid' && (
        <VaultGrid
          items={items}
          entitlement={entitlement}
          onRefresh={refreshItems}
          onLock={async () => {
            await fetch('/api/vault/lock', { method: 'POST', credentials: 'same-origin' });
            setPhase({ kind: 'unlock' });
          }}
        />
      )}

      {pendingSave && (
        <VaultSaveConfirmModal
          detail={pendingSave}
          phase={phase.kind}
          entitlement={entitlement}
          onDismiss={() => setPendingSave(null)}
          onSaved={() => {
            setPendingSave(null);
            if (phase.kind === 'grid') void refreshItems();
          }}
        />
      )}

      {showRecovery && recoveryCode && (
        <RecoveryCodeModal
          code={recoveryCode}
          onAcknowledge={() => { setShowRecovery(false); setRecoveryCode(null); }}
        />
      )}
    </div>
  );
}

// =====================================================================
// Header strip — tier + state badge.
// =====================================================================
function VaultHeader({ entitlement }: { entitlement: VaultEntitlementView | null }) {
  const badge = (() => {
    if (!entitlement) return null;
    if (entitlement.tier === 'free') {
      return <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-600 bg-ink-100 border border-ink-200/60 rounded-full px-2 py-0.5">Free — read-only once subscribed</span>;
    }
    if (entitlement.state === 'active') {
      return <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">Business · Active</span>;
    }
    if (entitlement.state === 'grace') {
      const until = entitlement.graceUntil ? new Date(entitlement.graceUntil).toLocaleDateString() : '';
      return <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">Grace until {until}</span>;
    }
    return <span className="text-[10px] font-semibold uppercase tracking-wide text-rose-700 bg-rose-50 border border-rose-200 rounded-full px-2 py-0.5">Locked — reactivate to restore</span>;
  })();
  return (
    <div className="flex items-center gap-2 px-4 py-2 border-b border-ink-200/60 bg-white/60">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-ink-700" aria-hidden="true">
        <path d="M3 7l9-4 9 4v6c0 5-4 8-9 10-5-2-9-5-9-10V7z" />
        <rect x="10" y="11" width="4" height="4" rx="0.5" />
        <path d="M12 7v4" />
      </svg>
      <div className="text-sm font-semibold text-ink-900">NEX Vault</div>
      <div className="flex-1" />
      {badge}
    </div>
  );
}

// =====================================================================
// Pin setup.
// =====================================================================
function VaultPinSetup({ onDone }: { onDone: (recoveryCode: string) => void }) {
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setErr(null);
    if (!/^\d{6}$/.test(pin)) { setErr('PIN must be exactly 6 digits.'); return; }
    if (pin !== confirm) { setErr("The two PINs don&apos;t match."); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/vault/pin/setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ pin }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({ error: 'unknown' }));
        setErr(b.error ?? 'setup_failed');
        return;
      }
      const body = await res.json() as { recoveryCode: string };
      onDone(body.recoveryCode);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="px-5 py-6 flex flex-col gap-4 overflow-y-auto">
      <div>
        <h2 className="text-base font-semibold text-ink-900">Set a 6-digit PIN</h2>
        <p className="text-sm text-ink-700 mt-1">
          Your Vault is private. The PIN unlocks it on this device and any
          device you sign into. If you lose the PIN, use the recovery code
          we&apos;ll show you next — it&apos;s the only way back in.
        </p>
      </div>
      <PinField label="PIN" value={pin} onChange={setPin} />
      <PinField label="Confirm PIN" value={confirm} onChange={setConfirm} />
      {err && <div className="text-sm text-rose-700">{err}</div>}
      <button
        type="button"
        disabled={busy}
        onClick={submit}
        className="rounded-md bg-ink-900 text-white px-3 py-2 text-sm font-semibold disabled:opacity-50"
      >{busy ? 'Setting up…' : 'Create vault'}</button>
    </div>
  );
}

// =====================================================================
// Pin unlock.
// =====================================================================
function VaultPinUnlock({
  onUnlocked,
  onCooldown,
  onRecover,
}: {
  onUnlocked: () => void;
  onCooldown: (until: string, attempts: number) => void;
  onRecover: (code: string, newPin: string) => Promise<{ ok: true } | { ok: false; error: string }>;
}) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPin, setNewPin] = useState('');

  async function submit() {
    setErr(null);
    if (!/^\d{6}$/.test(pin)) { setErr('Enter all 6 digits.'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/vault/pin/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ pin }),
      });
      if (res.ok) { onUnlocked(); return; }
      if (res.status === 423) {
        const b = await res.json() as { until: string; attempts?: number };
        onCooldown(b.until, b.attempts ?? 0);
        return;
      }
      const b = await res.json().catch(() => ({ error: 'unknown' }));
      setErr(b.error === 'invalid_pin' ? 'That PIN is incorrect.' : (b.error ?? 'verify_failed'));
    } finally {
      setBusy(false);
    }
  }

  async function doRecover() {
    setErr(null);
    if (!/^\d{6}$/.test(newPin)) { setErr('New PIN must be 6 digits.'); return; }
    setBusy(true);
    try {
      const r = await onRecover(recoveryCode, newPin);
      if (!r.ok) setErr(r.error === 'invalid_recovery' ? 'That recovery code is wrong.' : r.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="px-5 py-6 flex flex-col gap-4 overflow-y-auto">
      {!recoveryMode ? (
        <>
          <div>
            <h2 className="text-base font-semibold text-ink-900">Enter your PIN</h2>
            <p className="text-sm text-ink-700 mt-1">Vault stays unlocked for 5 minutes of activity.</p>
          </div>
          <PinField label="PIN" value={pin} onChange={setPin} />
          {err && <div className="text-sm text-rose-700">{err}</div>}
          <button
            type="button"
            disabled={busy}
            onClick={submit}
            className="rounded-md bg-ink-900 text-white px-3 py-2 text-sm font-semibold disabled:opacity-50"
          >{busy ? 'Checking…' : 'Unlock'}</button>
          <button
            type="button"
            onClick={() => setRecoveryMode(true)}
            className="text-xs text-ink-700 underline underline-offset-4"
          >Forgot PIN? Use recovery code</button>
        </>
      ) : (
        <>
          <div>
            <h2 className="text-base font-semibold text-ink-900">Recover with code</h2>
            <p className="text-sm text-ink-700 mt-1">
              Enter your 12-character recovery code. We&apos;ll set a new PIN
              and burn the old code; you&apos;ll get a fresh one.
            </p>
          </div>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-ink-700">Recovery code</span>
            <input
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
              placeholder="XXXX-XXXX-XXXX"
              className="rounded-md border border-ink-200 px-3 py-2 text-ink-900 bg-white"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
          <PinField label="New PIN" value={newPin} onChange={setNewPin} />
          {err && <div className="text-sm text-rose-700">{err}</div>}
          <button
            type="button"
            disabled={busy}
            onClick={doRecover}
            className="rounded-md bg-ink-900 text-white px-3 py-2 text-sm font-semibold disabled:opacity-50"
          >{busy ? 'Resetting…' : 'Reset PIN'}</button>
          <button
            type="button"
            onClick={() => { setRecoveryMode(false); setErr(null); }}
            className="text-xs text-ink-700 underline underline-offset-4"
          >Back to PIN entry</button>
        </>
      )}
    </div>
  );
}

// =====================================================================
// Cooldown screen — the vault refuses further attempts for `until`.
// =====================================================================
function VaultCooldown({
  until, attempts, onExpired,
}: { until: string; attempts: number; onExpired: () => void }) {
  const [remaining, setRemaining] = useState(() => Math.max(0, new Date(until).getTime() - Date.now()));
  useEffect(() => {
    const id = setInterval(() => {
      const r = Math.max(0, new Date(until).getTime() - Date.now());
      setRemaining(r);
      if (r <= 0) { clearInterval(id); onExpired(); }
    }, 500);
    return () => clearInterval(id);
  }, [until, onExpired]);
  const mm = Math.floor(remaining / 60_000);
  const ss = Math.floor((remaining % 60_000) / 1000);
  return (
    <div className="px-5 py-10 flex flex-col items-center gap-3 text-center">
      <div className="text-5xl">⏳</div>
      <h2 className="text-base font-semibold text-ink-900">Too many attempts</h2>
      <p className="text-sm text-ink-700">
        Try again in {mm}:{String(ss).padStart(2, '0')}. ({attempts} failed attempts)
      </p>
      <p className="text-xs text-ink-600">Your files are safe. Nothing has been deleted.</p>
    </div>
  );
}

// =====================================================================
// Grid.
// =====================================================================
function VaultGrid({
  items, entitlement, onRefresh, onLock,
}: {
  items: VaultItem[];
  entitlement: VaultEntitlementView | null;
  onRefresh: () => void;
  onLock: () => void;
}) {
  const [viewing, setViewing] = useState<VaultItem | null>(null);
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex items-center justify-between px-4 py-2 text-xs text-ink-700">
        <div>{items.length} saved item{items.length === 1 ? '' : 's'}</div>
        <button type="button" onClick={onLock} className="underline underline-offset-4">Lock</button>
      </div>
      {entitlement?.state === 'grace' && (
        <div className="mx-3 mb-2 rounded-md border border-amber-200 bg-amber-50 text-amber-800 text-xs px-3 py-2">
          Your Business subscription has ended. You can still view and
          download files until {entitlement.graceUntil ? new Date(entitlement.graceUntil).toLocaleDateString() : 'the grace period ends'}.
          New uploads are paused until you reactivate.
        </div>
      )}
      {entitlement?.state === 'locked' && (
        <div className="mx-3 mb-2 rounded-md border border-rose-200 bg-rose-50 text-rose-800 text-xs px-3 py-2">
          Vault access is locked. Your files are retained — reactivating
          Business restores access to everything.
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-6">
        {items.length === 0 ? (
          <div className="py-10 text-center text-sm text-ink-700">
            Hold a photo in chat for 3 seconds to save it here.
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1">
            {items.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => setViewing(it)}
                className="aspect-square relative rounded-md overflow-hidden bg-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                {it.kind === 'photo' ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.signedUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
                ) : (
                  <video src={it.signedUrl} className="absolute inset-0 w-full h-full object-cover" muted preload="metadata" />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
      {viewing && (
        <VaultItemView item={viewing} onClose={() => setViewing(null)} onDeleted={() => { setViewing(null); onRefresh(); }} />
      )}
    </div>
  );
}

function VaultItemView({
  item, onClose, onDeleted,
}: { item: VaultItem; onClose: () => void; onDeleted: () => void }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  async function doDelete() {
    setBusy(true);
    try {
      const res = await fetch(`/api/vault/items/${encodeURIComponent(item.id)}`, {
        method: 'DELETE', credentials: 'same-origin',
      });
      if (res.ok) onDeleted();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="absolute inset-0 z-20 bg-black/90 flex flex-col">
      <div className="flex items-center gap-2 px-3 py-2 text-white">
        <button onClick={onClose} className="p-2" aria-label="Close">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="flex-1 text-sm">{new Date(item.savedAt).toLocaleString()}</div>
        <button onClick={() => setConfirmDelete(true)} className="p-2" aria-label="Delete">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M6 6l1 14a2 2 0 002 2h6a2 2 0 002-2l1-14" />
          </svg>
        </button>
      </div>
      <div className="flex-1 min-h-0 grid place-items-center p-3">
        {item.kind === 'photo' ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.signedUrl} alt="" className="max-w-full max-h-full object-contain" />
        ) : (
          <video src={item.signedUrl} controls className="max-w-full max-h-full" />
        )}
      </div>
      {confirmDelete && (
        <div className="absolute inset-0 bg-black/70 grid place-items-center z-30">
          <div className="bg-white rounded-xl p-4 max-w-sm w-11/12 flex flex-col gap-3">
            <div className="text-sm font-semibold text-ink-900">Delete this item?</div>
            <p className="text-sm text-ink-700">This cannot be undone.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmDelete(false)} className="text-sm px-3 py-2 rounded-md text-ink-700">Cancel</button>
              <button disabled={busy} onClick={doDelete} className="text-sm px-3 py-2 rounded-md bg-rose-600 text-white disabled:opacity-50">
                {busy ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// =====================================================================
// Save confirmation — visible when a long-press has queued a save.
// =====================================================================
function VaultSaveConfirmModal({
  detail, phase, entitlement, onDismiss, onSaved,
}: {
  detail: VaultSaveRequestDetail;
  phase: Phase['kind'];
  entitlement: VaultEntitlementView | null;
  onDismiss: () => void;
  onSaved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const canSaveNow = phase === 'grid' && entitlement?.canSave === true;
  const needsSetup = phase === 'setup';
  const needsUnlock = phase === 'unlock' || phase === 'cooldown';
  const upgradeRequired = phase === 'grid' && entitlement && !entitlement.canSave;

  async function save() {
    setErr(null);
    setBusy(true);
    try {
      const res = await fetch('/api/vault/items', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ dataUrl: detail.dataUrl, sourceMessageId: detail.sourceMessageId }),
      });
      if (res.ok) { onSaved(); return; }
      if (res.status === 402) {
        setErr('Business plan required to save new files.');
        return;
      }
      if (res.status === 413) {
        setErr('File is too large for the vault.');
        return;
      }
      if (res.status === 423) {
        setErr('Vault is locked. Unlock first.');
        return;
      }
      const b = await res.json().catch(() => ({ error: 'unknown' }));
      setErr(b.error ?? 'save_failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="absolute inset-0 z-30 bg-black/60 grid place-items-center p-4">
      <div className="bg-white rounded-xl max-w-sm w-full flex flex-col gap-3 p-4">
        <div className="text-base font-semibold text-ink-900">Save to Private Vault?</div>
        <div className="rounded-md overflow-hidden border border-ink-200">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={detail.dataUrl} alt="" className="block w-full max-h-48 object-cover" />
        </div>
        <p className="text-sm text-ink-700">
          A copy will be saved to your vault. The original stays in chat.
        </p>
        {needsSetup && (
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1.5">
            Set a PIN first — it only takes a moment.
          </p>
        )}
        {needsUnlock && (
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1.5">
            Unlock the vault to save.
          </p>
        )}
        {upgradeRequired && (
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1.5">
            New uploads require an active Business subscription.
          </p>
        )}
        {err && <div className="text-sm text-rose-700">{err}</div>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onDismiss} className="text-sm px-3 py-2 rounded-md text-ink-700">Cancel</button>
          <button
            type="button"
            disabled={!canSaveNow || busy}
            onClick={save}
            className="text-sm px-3 py-2 rounded-md bg-ink-900 text-white disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// Recovery-code one-time modal.
// =====================================================================
function RecoveryCodeModal({
  code, onAcknowledge,
}: { code: string; onAcknowledge: () => void }) {
  const [acknowledged, setAcknowledged] = useState(false);
  const copyRef = useRef<HTMLButtonElement>(null);
  async function copy() {
    try { await navigator.clipboard.writeText(code); } catch { /* ignore */ }
    if (copyRef.current) copyRef.current.textContent = 'Copied';
  }
  return (
    <div className="absolute inset-0 z-40 bg-black/70 grid place-items-center p-4">
      <div className="bg-white rounded-xl max-w-sm w-full flex flex-col gap-3 p-4">
        <div className="text-base font-semibold text-ink-900">Save your recovery code</div>
        <p className="text-sm text-ink-700">
          This is the <strong>only</strong> way back in if you forget your PIN.
          We can&apos;t recover it for you. Write it down somewhere safe.
        </p>
        <div className="font-mono text-lg tracking-widest text-center px-3 py-3 bg-ink-50 border border-ink-200 rounded-md">
          {code}
        </div>
        <div className="flex justify-between gap-2">
          <button ref={copyRef} type="button" onClick={copy} className="text-sm px-3 py-2 rounded-md text-ink-800 border border-ink-200">Copy</button>
          <label className="flex items-center gap-2 text-xs text-ink-700">
            <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
            I&apos;ve saved it
          </label>
        </div>
        <button
          disabled={!acknowledged}
          onClick={onAcknowledge}
          className="text-sm px-3 py-2 rounded-md bg-ink-900 text-white disabled:opacity-50"
        >Continue</button>
      </div>
    </div>
  );
}

// =====================================================================
// Shared primitives.
// =====================================================================
function PinField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-ink-700">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder="------"
        className="rounded-md border border-ink-200 px-3 py-2 text-ink-900 bg-white tracking-widest text-center font-mono"
      />
    </label>
  );
}

function CenterMessage({ children }: { children: React.ReactNode }) {
  return <div className="h-full grid place-items-center text-sm text-ink-700 p-6 text-center">{children}</div>;
}
