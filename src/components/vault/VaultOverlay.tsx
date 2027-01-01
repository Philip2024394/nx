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
  | { kind: 'setup' }
  | { kind: 'unlock' }
  | { kind: 'cooldown'; until: string; attempts: number }
  | { kind: 'grid' };

export default function VaultOverlay() {
  // Owner directive 2026-12-21: the Vault page must DISPLAY with its
  // features visible from the moment it mounts. No loading takeover,
  // no error takeover. We seed the phase to `setup` (the first-time
  // entry — safest default because it reveals the PIN keypad and does
  // not pretend the user is unlocked). The refreshSession call then
  // reconciles to the real state (unlock / cooldown / grid) once the
  // backend answers. A banner surfaces any backend failure without
  // hiding the UI.
  const [phase, setPhase] = useState<Phase>({ kind: 'setup' });
  const [entitlement, setEntitlement] = useState<VaultEntitlementView | null>(null);
  const [items, setItems] = useState<VaultItem[]>([]);
  const [pendingSave, setPendingSave] = useState<VaultSaveRequestDetail | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [showRecovery, setShowRecovery] = useState(false);
  // Owner directive 2026-12-21: when the backend session read fails
  // (service-role missing, 5xx, network timeout, etc.) the Vault page
  // must still render with all its features visible — only a non-
  // blocking banner at the top signals the degraded state. We keep the
  // error message as an independent state so the phase can still show
  // the setup / unlock / grid UI underneath.
  const [backendError, setBackendError] = useState<string | null>(null);

  // Fetch session + entitlement on mount with transparent retries.
  //
  // The user previously saw "The vault backend didn't respond in time"
  // whenever the Next.js dev server was cold-compiling the /api/vault/*
  // routes on first request — a benign startup cost, not a real outage.
  // Fix (owner directive 2026-12-21): the fetch is now durable.
  //
  //  - 25s per-attempt timeout (up from 10s) tolerates cold compiles.
  //  - Up to 3 attempts with 500ms / 1500ms backoffs. The banner only
  //    appears after all three fail — a genuine persistent outage.
  //  - Auto-retry fires when the tab becomes visible again (handled
  //    separately in the visibilitychange effect below) so leaving and
  //    returning restores a dropped connection without any user action.
  //  - AbortError on the final attempt still reports `timeout`; pure
  //    network failures report their underlying Error.message. The
  //    inline submit error paths in the sub-components are untouched.
  const doFetchOnce = async (signal: AbortSignal) => {
    const [sRes, eRes] = await Promise.all([
      fetch('/api/vault/pin/status', { credentials: 'same-origin', signal }),
      fetch('/api/vault/entitlement', { credentials: 'same-origin', signal }),
    ]);
    if (!sRes.ok) throw new Error(`status_${sRes.status}`);
    const session = (await sRes.json()) as VaultSession;
    let entitlementView: VaultEntitlementView | null = null;
    if (eRes.ok) {
      const ent = (await eRes.json()) as { entitlement: VaultEntitlementView };
      entitlementView = ent.entitlement;
    }
    return { session, entitlementView };
  };

  const refreshSession = useCallback(async () => {
    // Deliberately NOT resetting phase here — the user is already
    // looking at the Vault UI (setup / unlock / grid). We only swap
    // phases once the backend returns a real session state. Owner
    // directive 2026-12-21: no loading takeover.
    setBackendError(null);

    const backoffsMs = [0, 500, 1500];
    let lastError: unknown = null;

    for (let attempt = 0; attempt < backoffsMs.length; attempt++) {
      const wait = backoffsMs[attempt] ?? 0;
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 25_000);
      try {
        const { session, entitlementView } = await doFetchOnce(ac.signal);
        clearTimeout(timer);
        if (entitlementView) setEntitlement(entitlementView);
        if (!session.hasPin) {
          setPhase({ kind: 'setup' });
        } else if (session.unlock.status === 'cooldown') {
          setPhase({ kind: 'cooldown', until: session.unlock.until, attempts: session.unlock.attempts });
        } else if (session.unlock.status === 'unlocked') {
          setPhase({ kind: 'grid' });
        } else {
          setPhase({ kind: 'unlock' });
        }
        // Success — short-circuit before the banner fires.
        return;
      } catch (e: unknown) {
        clearTimeout(timer);
        lastError = e;
        // Fall through to next attempt.
      }
    }

    // All attempts failed — degrade to setup phase with a dismissible
    // banner. The sub-components' own submit paths will show inline
    // errors if their own calls fail; nothing here is a hard block.
    const message =
      lastError instanceof DOMException && lastError.name === 'AbortError'
        ? 'timeout'
        : lastError instanceof Error
          ? lastError.message
          : 'load_failed';
    setBackendError(message);
    setPhase({ kind: 'setup' });
  }, []);

  useEffect(() => { void refreshSession(); }, [refreshSession]);

  // Auto-recovery: if the banner is showing and the tab regains focus
  // (or visibility), silently re-attempt. Dev-server HMR, laptop sleep,
  // and transient network blips all drop into this path so the owner
  // never has to click Retry manually unless the backend is still
  // actually down after a visibility cycle.
  useEffect(() => {
    if (!backendError) return;
    const retry = () => { void refreshSession(); };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') retry();
    };
    window.addEventListener('focus', retry);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', retry);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [backendError, refreshSession]);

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
  // No loading phase: we seeded `phase` to 'setup' on mount so the user
  // sees the Vault UI immediately. Subsequent fetch results reconcile
  // the phase in place.

  return (
    <div className="flex flex-col h-full relative">
      {/* Owner directive 2026-12-21: no × close button on home-page
          containers (vault/profile/about/location). Users divert via the
          four primary nav icons (SHOP/PROFILE/ABOUT/LOCATION in the
          header), the burger menu's settings links, or browser Back. */}
      <VaultHeader entitlement={entitlement} />
      {backendError && (
        <VaultBackendBanner
          message={backendError}
          onRetry={() => { void refreshSession(); }}
          onDismiss={() => setBackendError(null)}
        />
      )}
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
  // Owner directive 2026-12-21: only ONE Vault mark in the header area —
  // the big centered VaultBigIcon below is the single visual anchor, so
  // this strip no longer repeats a shield icon + "NEX Vault" title. We
  // also dropped the "Free — read-only once subscribed" badge: the free
  // state is the default and advertising it on every open added noise
  // without helping the owner act. Paid/grace/locked badges remain so
  // the owner can see subscription health at a glance.
  const badge = (() => {
    if (!entitlement) return null;
    if (entitlement.tier === 'free') return null;
    if (entitlement.state === 'active') {
      return <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-200 bg-emerald-500/15 ring-1 ring-inset ring-emerald-400/30 rounded-full px-2 py-0.5">Business · Active</span>;
    }
    if (entitlement.state === 'grace') {
      const until = entitlement.graceUntil ? new Date(entitlement.graceUntil).toLocaleDateString() : '';
      return <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-200 bg-amber-500/15 ring-1 ring-inset ring-amber-400/30 rounded-full px-2 py-0.5">Grace until {until}</span>;
    }
    return <span className="text-[10px] font-semibold uppercase tracking-wide text-rose-200 bg-rose-500/15 ring-1 ring-inset ring-rose-400/30 rounded-full px-2 py-0.5">Locked — reactivate to restore</span>;
  })();
  if (!badge) return null;
  return (
    <div className="flex items-center justify-end px-4 py-2 border-b border-brand-500/20 bg-black/40 backdrop-blur-sm">
      {badge}
    </div>
  );
}

// =====================================================================
// Backend-degraded banner. Sits directly under VaultHeader when the
// initial session read fails (e.g. Supabase service-role missing, 5xx,
// network timeout). The rest of the Vault UI stays visible underneath
// so the user can see the PIN setup / unlock / grid as it would look
// when connected — only submits that actually hit the broken backend
// will fail, and those surface their own inline errors.
// =====================================================================
function VaultBackendBanner({
  message,
  onRetry,
  onDismiss,
}: {
  message: string;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  const friendly =
    message === 'timeout'
      ? "The vault backend didn't respond in time."
      : 'Vault backend is unreachable right now.';
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2 px-4 py-2 border-b border-amber-400/30 bg-amber-500/15 text-amber-100 backdrop-blur-sm"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
      <div className="text-xs flex-1 min-w-0">
        <div className="font-semibold">{friendly}</div>
        <div className="text-[11px] text-amber-200/80">
          You can see the Vault, but saves and unlocks will fail until the connection returns.
        </div>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="text-[11px] font-semibold rounded-md bg-amber-500/80 text-ink-900 px-2 py-1 hover:bg-amber-400 ring-1 ring-amber-300/40"
      >
        Retry
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="text-amber-100/70 hover:text-amber-100 text-sm leading-none px-1"
      >
        ✕
      </button>
    </div>
  );
}

// =====================================================================
// Pin setup — two-step flow: enter → confirm.
//
// Owner directive 2026-12-21: 4-digit PIN (reduced from 6). Do not
// show both PIN + Confirm PIN fields at once. The owner enters their
// PIN once (4 single-digit boxes), and only after all 4 digits are
// filled does the UI advance to the confirmation step with a fresh
// empty set of boxes. Entropy loss is offset server-side by the 24h
// lockout on the 5th consecutive wrong attempt.
// =====================================================================
const PIN_LENGTH = 4;
function VaultPinSetup({ onDone }: { onDone: (recoveryCode: string) => void }) {
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const doSubmit = useCallback(async (finalPin: string) => {
    setBusy(true);
    try {
      const res = await fetch('/api/vault/pin/setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ pin: finalPin }),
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
  }, [onDone]);

  // Advance from step 1 → step 2 once all PIN_LENGTH digits are in.
  useEffect(() => {
    if (step === 'enter' && pin.length === PIN_LENGTH) {
      setErr(null);
      setConfirm('');
      setStep('confirm');
    }
  }, [step, pin]);

  // Auto-verify step 2 as soon as the user fills all PIN_LENGTH digits.
  // Match → submit. Mismatch → reset to step 1 with an error.
  useEffect(() => {
    if (step !== 'confirm' || confirm.length !== PIN_LENGTH || busy) return;
    if (confirm === pin) {
      void doSubmit(pin);
    } else {
      setErr("The PINs didn't match — please try again.");
      setPin('');
      setConfirm('');
      setStep('enter');
    }
  }, [step, confirm, pin, busy, doSubmit]);

  return (
    <div className="flex-1 overflow-y-auto chat-scroll">
      <div className="min-h-full flex flex-col items-center justify-center px-6 py-8 gap-5 text-center">
        <VaultBigIcon />
        <div>
          <h2 className="text-lg font-semibold text-white">
            {step === 'enter' ? 'Set a 4-digit PIN' : 'Confirm your PIN'}
          </h2>
          <p className="text-sm text-white/80 mt-2 max-w-[18rem] mx-auto">
            {step === 'enter'
              ? 'Your Vault is private. The PIN unlocks it on this device and any device you sign into.'
              : 'Enter the same 4 digits again to confirm.'}
          </p>
        </div>
        <PinBoxes
          key={step}
          value={step === 'enter' ? pin : confirm}
          onChange={step === 'enter' ? setPin : setConfirm}
          disabled={busy}
          autoFocus
        />
        {err && <div className="text-sm text-rose-300">{err}</div>}
        {busy && <div className="text-xs text-white/55">Creating your vault…</div>}
      </div>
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

  const submit = useCallback(async (finalPin: string) => {
    setErr(null);
    setBusy(true);
    try {
      const res = await fetch('/api/vault/pin/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ pin: finalPin }),
      });
      if (res.ok) { onUnlocked(); return; }
      if (res.status === 423) {
        const b = await res.json() as { until: string; attempts?: number };
        onCooldown(b.until, b.attempts ?? 0);
        return;
      }
      const b = await res.json().catch(() => ({ error: 'unknown' }));
      setErr(b.error === 'invalid_pin' ? 'That PIN is incorrect.' : (b.error ?? 'verify_failed'));
      setPin('');
    } finally {
      setBusy(false);
    }
  }, [onUnlocked, onCooldown]);

  // Auto-submit the moment all PIN_LENGTH digits are entered.
  useEffect(() => {
    if (!recoveryMode && !busy && pin.length === PIN_LENGTH) void submit(pin);
  }, [pin, recoveryMode, busy, submit]);

  async function doRecover() {
    setErr(null);
    if (!new RegExp(`^\\d{${PIN_LENGTH}}$`).test(newPin)) {
      setErr(`New PIN must be ${PIN_LENGTH} digits.`);
      return;
    }
    setBusy(true);
    try {
      const r = await onRecover(recoveryCode, newPin);
      if (!r.ok) setErr(r.error === 'invalid_recovery' ? 'That recovery code is wrong.' : r.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex-1 overflow-y-auto chat-scroll">
      <div className="min-h-full flex flex-col items-center justify-center px-6 py-8 gap-5 text-center">
        {!recoveryMode ? (
          <>
            <VaultBigIcon />
            <div>
              <h2 className="text-lg font-semibold text-white">Enter your {PIN_LENGTH}-digit PIN</h2>
              <p className="text-sm text-white/80 mt-2 max-w-[18rem] mx-auto">Vault stays unlocked for 5 minutes of activity.</p>
            </div>
            <PinBoxes value={pin} onChange={setPin} disabled={busy} autoFocus />
            {err && <div className="text-sm text-rose-300">{err}</div>}
            {busy && <div className="text-xs text-white/55">Checking…</div>}
            <button
              type="button"
              onClick={() => setRecoveryMode(true)}
              className="text-xs text-white/80 underline underline-offset-4"
            >Forgot PIN? Use recovery code</button>
          </>
        ) : (
          <>
            <VaultBigIcon />
            <div>
              <h2 className="text-lg font-semibold text-white">Recover with code</h2>
              <p className="text-sm text-white/80 mt-2 max-w-[18rem] mx-auto">
                Enter your 12-character recovery code. We&apos;ll set a new PIN
                and burn the old code; you&apos;ll get a fresh one.
              </p>
            </div>
            <label className="w-full max-w-[16rem] flex flex-col gap-1 text-sm text-left">
              <span className="text-white/80">Recovery code</span>
              <input
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                placeholder="XXXX-XXXX-XXXX"
                className="rounded-md border border-brand-500/30 bg-black/55 px-3 py-2 text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-brand-500/60"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
              />
            </label>
            <div className="flex flex-col items-center gap-1">
              <span className="text-xs text-white/80">New PIN</span>
              <PinBoxes value={newPin} onChange={setNewPin} disabled={busy} />
            </div>
            {err && <div className="text-sm text-rose-300">{err}</div>}
            <button
              type="button"
              disabled={busy}
              onClick={doRecover}
              className="w-full max-w-[16rem] rounded-md bg-brand-500 text-white ring-1 ring-brand-400/40 shadow-[0_2px_8px_rgba(255,114,0,0.35)] hover:bg-brand-600 px-3 py-2.5 text-sm font-semibold disabled:opacity-50 disabled:shadow-none"
            >{busy ? 'Resetting…' : 'Reset PIN'}</button>
            <button
              type="button"
              onClick={() => { setRecoveryMode(false); setErr(null); }}
              className="text-xs text-white/80 underline underline-offset-4"
            >Back to PIN entry</button>
          </>
        )}
      </div>
    </div>
  );
}

// =====================================================================
// Big centered Vault icon. Used on the Vault home (setup/unlock) so the
// first thing the owner sees in the container is a large shield-lock
// mark + the PIN prompt — matches the owner's 2026-12-21 direction.
// =====================================================================
function VaultBigIcon() {
  // Owner-supplied artwork 2026-12-21 — glossy 3D secure-vault icon at
  // /public/vault-logo.png (sourced from the owner's Downloads folder).
  // Replaces the earlier inline shield+lock SVG.
  return (
    <img
      src="/vault-logo.png"
      alt=""
      aria-hidden="true"
      className="w-20 h-20 object-contain select-none pointer-events-none"
      draggable={false}
    />
  );
}

// =====================================================================
// Cooldown screen — the vault refuses further attempts for `until`.
//
// Owner directive 2026-12-21: after 5 wrong PIN entries the cooldown is
// 24 hours, and the on-screen copy must explicitly read
// "please wait 24 hours to try again". Shorter cooldowns (attempt 3-4)
// keep the countdown display so the user sees they can retry soon.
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

  const isLongLockout = attempts >= 5;
  const hh = Math.floor(remaining / 3_600_000);
  const mm = Math.floor((remaining % 3_600_000) / 60_000);
  const ss = Math.floor((remaining % 60_000) / 1000);
  const shortCountdown = `${mm}:${String(ss).padStart(2, '0')}`;
  const longCountdown = `${hh}h ${String(mm).padStart(2, '0')}m`;

  return (
    <div className="px-5 py-10 flex flex-col items-center gap-3 text-center">
      <div className="text-5xl">⏳</div>
      <h2 className="text-base font-semibold text-white">Too many attempts</h2>
      {isLongLockout ? (
        <>
          <p className="text-sm text-white/80 max-w-[20rem]">
            Please wait 24 hours to try again.
          </p>
          <p className="text-xs text-white/60">Time remaining: {longCountdown}</p>
        </>
      ) : (
        <p className="text-sm text-white/80">
          Try again in {shortCountdown}. ({attempts} failed attempts)
        </p>
      )}
      <p className="text-xs text-white/60">Your files are safe. Nothing has been deleted.</p>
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
      <div className="flex items-center justify-between px-4 py-2 text-xs text-white/80">
        <div>{items.length} saved item{items.length === 1 ? '' : 's'}</div>
        <button type="button" onClick={onLock} className="underline underline-offset-4">Lock</button>
      </div>
      {entitlement?.state === 'grace' && (
        <div className="mx-3 mb-2 rounded-md ring-1 ring-inset ring-amber-400/30 bg-amber-500/15 text-amber-100 text-xs px-3 py-2">
          Your Business subscription has ended. You can still view and
          download files until {entitlement.graceUntil ? new Date(entitlement.graceUntil).toLocaleDateString() : 'the grace period ends'}.
          New uploads are paused until you reactivate.
        </div>
      )}
      {entitlement?.state === 'locked' && (
        <div className="mx-3 mb-2 rounded-md ring-1 ring-inset ring-rose-400/30 bg-rose-500/15 text-rose-100 text-xs px-3 py-2">
          Vault access is locked. Your files are retained — reactivating
          Business restores access to everything.
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-6">
        {items.length === 0 ? (
          <div className="py-10 text-center text-sm text-white/80">
            Hold a photo in chat for 3 seconds to save it here.
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1">
            {items.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => setViewing(it)}
                className="aspect-square relative rounded-md overflow-hidden bg-black/40 ring-1 ring-inset ring-white/10 focus:outline-none focus:ring-2 focus:ring-brand-500"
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
          <div className="bg-ink-900/90 ring-1 ring-inset ring-brand-500/30 backdrop-blur rounded-xl p-4 max-w-sm w-11/12 flex flex-col gap-3">
            <div className="text-sm font-semibold text-white">Delete this item?</div>
            <p className="text-sm text-white/80">This cannot be undone.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmDelete(false)} className="text-sm px-3 py-2 rounded-md text-white/80 hover:text-white">Cancel</button>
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
      <div className="bg-ink-900/90 ring-1 ring-inset ring-brand-500/30 backdrop-blur rounded-xl max-w-sm w-full flex flex-col gap-3 p-4">
        <div className="text-base font-semibold text-white">Save to Private Vault?</div>
        <div className="rounded-md overflow-hidden border border-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={detail.dataUrl} alt="" className="block w-full max-h-48 object-cover" />
        </div>
        <p className="text-sm text-white/80">
          A copy will be saved to your vault. The original stays in chat.
        </p>
        {needsSetup && (
          <p className="text-sm text-amber-100 bg-amber-500/15 ring-1 ring-inset ring-amber-400/30 rounded-md px-2 py-1.5">
            Set a PIN first — it only takes a moment.
          </p>
        )}
        {needsUnlock && (
          <p className="text-sm text-amber-100 bg-amber-500/15 ring-1 ring-inset ring-amber-400/30 rounded-md px-2 py-1.5">
            Unlock the vault to save.
          </p>
        )}
        {upgradeRequired && (
          <p className="text-sm text-amber-100 bg-amber-500/15 ring-1 ring-inset ring-amber-400/30 rounded-md px-2 py-1.5">
            New uploads require an active Business subscription.
          </p>
        )}
        {err && <div className="text-sm text-rose-300">{err}</div>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onDismiss} className="text-sm px-3 py-2 rounded-md text-white/80 hover:text-white">Cancel</button>
          <button
            type="button"
            disabled={!canSaveNow || busy}
            onClick={save}
            className="text-sm px-3 py-2 rounded-md bg-brand-500 text-white ring-1 ring-brand-400/40 shadow-[0_2px_8px_rgba(255,114,0,0.35)] hover:bg-brand-600 disabled:opacity-50 disabled:shadow-none"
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
      <div className="bg-ink-900/90 ring-1 ring-inset ring-brand-500/30 backdrop-blur rounded-xl max-w-sm w-full flex flex-col gap-3 p-4">
        <div className="text-base font-semibold text-white">Save your recovery code</div>
        <p className="text-sm text-white/80">
          This is the <strong>only</strong> way back in if you forget your PIN.
          We can&apos;t recover it for you. Write it down somewhere safe.
        </p>
        <div className="font-mono text-lg tracking-widest text-center px-3 py-3 bg-black/55 ring-1 ring-inset ring-brand-500/30 text-white rounded-md">
          {code}
        </div>
        <div className="flex justify-between gap-2">
          <button ref={copyRef} type="button" onClick={copy} className="text-sm px-3 py-2 rounded-md text-white/85 bg-black/40 ring-1 ring-inset ring-white/15 hover:bg-black/55">Copy</button>
          <label className="flex items-center gap-2 text-xs text-white/80">
            <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
            I&apos;ve saved it
          </label>
        </div>
        <button
          disabled={!acknowledged}
          onClick={onAcknowledge}
          className="text-sm px-3 py-2 rounded-md bg-brand-500 text-white ring-1 ring-brand-400/40 shadow-[0_2px_8px_rgba(255,114,0,0.35)] hover:bg-brand-600 disabled:opacity-50 disabled:shadow-none"
        >Continue</button>
      </div>
    </div>
  );
}

// =====================================================================
// Shared primitives.
// =====================================================================
// =====================================================================
// PinBoxes — PIN_LENGTH single-digit boxes with auto-advance + backspace.
//
// Owner directive 2026-12-21: the Vault PIN entry must be rendered as
// individual digit containers (PIN_LENGTH boxes), not a single input.
// Each box accepts exactly one digit, focus auto-advances on input,
// Backspace on an empty box jumps focus back to the previous one.
// Paste support splits across the boxes so auto-fill still works.
//
// The parent supplies `value` (0..PIN_LENGTH digits) and gets the
// normalised numeric string via `onChange`. `autoFocus` focuses the
// first box on mount; `disabled` greys everything during busy submits.
// =====================================================================
function PinBoxes({
  value,
  onChange,
  disabled = false,
  autoFocus = false,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>(
    Array.from({ length: PIN_LENGTH }, () => null)
  );

  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus();
  }, [autoFocus]);

  // Keep focus on the next-empty box when `value` changes (e.g. after
  // the parent resets to '' on a mismatch).
  useEffect(() => {
    const empty = value.length;
    if (empty < PIN_LENGTH) refs.current[empty]?.focus();
  }, [value]);

  const digits = Array.from({ length: PIN_LENGTH }, (_, i) => value[i] ?? '');

  const setDigit = (i: number, d: string) => {
    const clean = d.replace(/\D/g, '').slice(0, 1);
    const arr = Array.from({ length: PIN_LENGTH }, (_, k) => value[k] ?? '');
    arr[i] = clean;
    const next = arr.join('').replace(/\s+/g, '');
    onChange(next);
    if (clean && i < PIN_LENGTH - 1) refs.current[i + 1]?.focus();
  };

  const onKeyDown = (i: number) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if ((digits[i] ?? '') === '') {
        // Empty box: move focus back and clear that one.
        if (i > 0) {
          e.preventDefault();
          const arr = Array.from({ length: PIN_LENGTH }, (_, k) => value[k] ?? '');
          arr[i - 1] = '';
          onChange(arr.join(''));
          refs.current[i - 1]?.focus();
        }
      } else {
        // Non-empty: clear this box in place.
        e.preventDefault();
        const arr = Array.from({ length: PIN_LENGTH }, (_, k) => value[k] ?? '');
        arr[i] = '';
        onChange(arr.join(''));
      }
    } else if (e.key === 'ArrowLeft' && i > 0) {
      e.preventDefault();
      refs.current[i - 1]?.focus();
    } else if (e.key === 'ArrowRight' && i < PIN_LENGTH - 1) {
      e.preventDefault();
      refs.current[i + 1]?.focus();
    }
  };

  const onPaste = (i: number) => (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, PIN_LENGTH - i);
    if (!text) return;
    e.preventDefault();
    const arr = Array.from({ length: PIN_LENGTH }, (_, k) => value[k] ?? '');
    for (let k = 0; k < text.length; k++) arr[i + k] = text[k] ?? '';
    onChange(arr.join(''));
    const nextFocus = Math.min(PIN_LENGTH - 1, i + text.length);
    refs.current[nextFocus]?.focus();
  };

  return (
    <div className="flex items-center justify-center gap-2" role="group" aria-label={`${PIN_LENGTH}-digit PIN`}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          value={d}
          onChange={(e) => setDigit(i, e.target.value.slice(-1))}
          onKeyDown={onKeyDown(i)}
          onPaste={onPaste(i)}
          onFocus={(e) => e.currentTarget.select()}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={1}
          disabled={disabled}
          aria-label={`Digit ${i + 1} of ${PIN_LENGTH}`}
          className="w-10 h-12 text-center text-lg font-semibold rounded-md bg-black/55 ring-1 ring-inset ring-brand-500/40 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-brand-500/80 shadow-[0_2px_8px_rgba(255,114,0,0.20)] disabled:opacity-50 disabled:shadow-none"
        />
      ))}
    </div>
  );
}

function CenterMessage({ children }: { children: React.ReactNode }) {
  return <div className="h-full grid place-items-center text-sm text-white/80 p-6 text-center">{children}</div>;
}
