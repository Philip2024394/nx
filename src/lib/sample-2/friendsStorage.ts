/**
 * Sample 2 — Friends/Connect device-local storage.
 *
 * Owner directive 2026-12-31: prototype the "Connect by nexapp ID"
 * pattern in sample-2 as a visual reference before the real Friends
 * Chat workstream builds it with durable storage + notifications.
 *
 * Model (demo-only, localStorage):
 *   • me           — persistent per-device nexapp ID shown in the UI
 *   • outbound     — requests I have sent; each has a 72h deadline,
 *                    after which the request (and its card) silently
 *                    disappears if the recipient has not responded
 *   • inbound      — requests other people have sent me; same 72h
 *                    deadline; silently disappears on expiry
 *   • friends      — accepted connections (bi-directional in the real
 *                    product, but single-sided in this demo since
 *                    there's no second device)
 *
 * This file does NOT connect to any backend. Nothing leaves this
 * browser. When the real Friends Chat workstream builds this, it
 * must enforce 72h expiry server-side (clients cannot be trusted
 * with silent-expiry semantics).
 */
'use client';

const STORAGE_KEY = 'sample2.friends.v1';
const SEED_FLAG_KEY = 'sample2.friends.seed.v1';
const INVITED_BY_KEY = 'sample2.chat.invitedBy.v1';
const INVITED_BY_DISMISS_KEY = 'sample2.chat.invitedBy.dismissed.v1';

export const SAMPLE2_FRIEND_REQUEST_TTL_MS = 72 * 60 * 60 * 1000;

export interface Sample2FriendRequestOutbound {
  /** Request id — stable so UI can key on it. */
  id: string;
  /** The nexapp ID I entered. */
  toNexappId: string;
  /** When I pressed Connect. */
  sentAt: number;
  /** sentAt + 72h — when the request silently expires. */
  expiresAt: number;
  /** Optional one-line note the sender attached. */
  note?: string;
}

export interface Sample2FriendRequestInbound {
  id: string;
  fromNexappId: string;
  /** Optional display name the sender chose; may be empty. */
  fromDisplayName?: string;
  receivedAt: number;
  expiresAt: number;
  note?: string;
  /** Carried over to the Friend record on accept. */
  hasShop?: boolean;
  shopName?: string;
  shopHref?: string;
}

export interface Sample2Friend {
  nexappId: string;
  displayName?: string;
  connectedAt: number;
  /** Shop affordance on contact card — cart thumbnail on the right. */
  hasShop?: boolean;
  shopName?: string;
  shopHref?: string;
}

/**
 * The person who invited this user onto the app. Written once (first-
 * writer-wins) when:
 *   • an inbound request is accepted (sender becomes inviter if empty), or
 *   • the demo seed runs (seeds X Rated Boss for the sample-2 tour).
 *
 * Surfaces as the "Invited by" strip above the chat composer. Tapping
 * opens the inviter's shop (if `shopHref` set) or chat with them.
 *
 * Owner directive 2026-12-31: this is an attribution record, not an
 * ad; first-writer-wins semantics + a sticky dismiss flag keep it honest.
 */
export interface Sample2InvitedBy {
  nexappId: string;
  displayName?: string;
  hasShop?: boolean;
  shopName?: string;
  shopHref?: string;
  /** When the attribution was first recorded. */
  at: number;
}

interface FriendsState {
  me: { nexappId: string; createdAt: number };
  outbound: Sample2FriendRequestOutbound[];
  inbound: Sample2FriendRequestInbound[];
  friends: Sample2Friend[];
}

const listeners = new Set<() => void>();
const invitedByListeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore listener errors */
    }
  });
}

function emitInvitedBy() {
  invitedByListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore listener errors */
    }
  });
}

function safeLS(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    const k = `__sample2_friends_probe_${Math.random()}`;
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Short, memorable, @-prefixed id. Six base36 chars = ~2.1B space. */
function generateNexappId(): string {
  const n = Math.floor(Math.random() * 36 ** 6);
  const s = n.toString(36).padStart(6, '0');
  return `@nx-${s}`;
}

function defaultState(): FriendsState {
  return {
    me: { nexappId: generateNexappId(), createdAt: Date.now() },
    outbound: [],
    inbound: [],
    friends: [],
  };
}

function normalise(raw: unknown): FriendsState {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<FriendsState>;
  const me =
    r.me &&
    typeof r.me === 'object' &&
    typeof r.me.nexappId === 'string' &&
    typeof r.me.createdAt === 'number'
      ? { nexappId: r.me.nexappId, createdAt: r.me.createdAt }
      : base.me;
  const outbound = Array.isArray(r.outbound)
    ? r.outbound.filter(
        (x): x is Sample2FriendRequestOutbound =>
          !!x &&
          typeof x === 'object' &&
          typeof (x as Sample2FriendRequestOutbound).id === 'string' &&
          typeof (x as Sample2FriendRequestOutbound).toNexappId === 'string' &&
          typeof (x as Sample2FriendRequestOutbound).sentAt === 'number' &&
          typeof (x as Sample2FriendRequestOutbound).expiresAt === 'number',
      )
    : [];
  const inbound = Array.isArray(r.inbound)
    ? r.inbound.filter(
        (x): x is Sample2FriendRequestInbound =>
          !!x &&
          typeof x === 'object' &&
          typeof (x as Sample2FriendRequestInbound).id === 'string' &&
          typeof (x as Sample2FriendRequestInbound).fromNexappId === 'string' &&
          typeof (x as Sample2FriendRequestInbound).receivedAt === 'number' &&
          typeof (x as Sample2FriendRequestInbound).expiresAt === 'number',
      )
    : [];
  const friends = Array.isArray(r.friends)
    ? r.friends.filter(
        (x): x is Sample2Friend =>
          !!x &&
          typeof x === 'object' &&
          typeof (x as Sample2Friend).nexappId === 'string' &&
          typeof (x as Sample2Friend).connectedAt === 'number',
      )
    : [];
  return { me, outbound, inbound, friends };
}

function readState(): FriendsState {
  const ls = safeLS();
  if (!ls) return defaultState();
  try {
    const raw = ls.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = defaultState();
      ls.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return normalise(JSON.parse(raw));
  } catch {
    return defaultState();
  }
}

function writeState(next: FriendsState): void {
  const ls = safeLS();
  if (!ls) return;
  try {
    ls.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota errors — demo only */
  }
  emit();
}

/**
 * Prune outbound + inbound requests whose `expiresAt` has passed.
 * Called on page mount and every 60s by the Friends page. Returns the
 * pruned state so callers can act on it without a second read.
 */
export function expireStale(now: number = Date.now()): FriendsState {
  const state = readState();
  const outbound = state.outbound.filter((r) => r.expiresAt > now);
  const inbound = state.inbound.filter((r) => r.expiresAt > now);
  if (
    outbound.length !== state.outbound.length ||
    inbound.length !== state.inbound.length
  ) {
    const next = { ...state, outbound, inbound };
    writeState(next);
    return next;
  }
  return state;
}

export function loadFriendsState(): FriendsState {
  return expireStale();
}

export function myNexappId(): string {
  return readState().me.nexappId;
}

/** Normalises user input into an `@nx-…` form. Accepts with or without
 *  the `@` prefix. Returns `null` for input that can't be a nexapp ID
 *  (empty, too short, illegal chars). */
export function normaliseNexappId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const stripped = trimmed.startsWith('@') ? trimmed.slice(1) : trimmed;
  // Allow letters, digits, dash, underscore. 3-40 chars.
  if (!/^[a-zA-Z0-9_-]{3,40}$/.test(stripped)) return null;
  return `@${stripped}`;
}

/**
 * Create a new outbound request.
 * Returns the created request, or `null` if the input was invalid /
 * the target is already you, already a friend, or already pending.
 */
export function sendRequest(
  rawTargetId: string,
  note?: string,
): Sample2FriendRequestOutbound | null {
  const target = normaliseNexappId(rawTargetId);
  if (!target) return null;
  const state = expireStale();
  if (target === state.me.nexappId) return null;
  if (state.friends.some((f) => f.nexappId === target)) return null;
  if (state.outbound.some((r) => r.toNexappId === target)) return null;
  const now = Date.now();
  const req: Sample2FriendRequestOutbound = {
    id: `out_${now}_${Math.floor(Math.random() * 1_000_000).toString(36)}`,
    toNexappId: target,
    sentAt: now,
    expiresAt: now + SAMPLE2_FRIEND_REQUEST_TTL_MS,
    note: note?.trim() || undefined,
  };
  writeState({ ...state, outbound: [...state.outbound, req] });
  return req;
}

/** Cancel an outbound request before the recipient has responded. */
export function cancelOutbound(requestId: string): void {
  const state = readState();
  const next = {
    ...state,
    outbound: state.outbound.filter((r) => r.id !== requestId),
  };
  writeState(next);
}

/** Accept an inbound request → becomes a friend, inbound entry removed. */
export function acceptInbound(requestId: string): Sample2Friend | null {
  const state = readState();
  const req = state.inbound.find((r) => r.id === requestId);
  if (!req) return null;
  const friend: Sample2Friend = {
    nexappId: req.fromNexappId,
    displayName: req.fromDisplayName,
    connectedAt: Date.now(),
    hasShop: req.hasShop,
    shopName: req.shopName,
    shopHref: req.shopHref,
  };
  const next: FriendsState = {
    ...state,
    inbound: state.inbound.filter((r) => r.id !== requestId),
    friends: state.friends.some((f) => f.nexappId === friend.nexappId)
      ? state.friends
      : [...state.friends, friend],
  };
  writeState(next);
  // First-writer-wins attribution. If this user has no inviter recorded
  // yet, the sender of this freshly-accepted invite becomes it.
  setInvitedBy({
    nexappId: friend.nexappId,
    displayName: friend.displayName,
    hasShop: friend.hasShop,
    shopName: friend.shopName,
    shopHref: friend.shopHref,
    at: Date.now(),
  });
  return friend;
}

/** Reject an inbound request — request disappears, no friendship. */
export function rejectInbound(requestId: string): void {
  const state = readState();
  const next = {
    ...state,
    inbound: state.inbound.filter((r) => r.id !== requestId),
  };
  writeState(next);
}

/** Remove a friend (demo-only — real Friends Chat may want a confirmation). */
export function removeFriend(nexappId: string): void {
  const state = readState();
  const next = {
    ...state,
    friends: state.friends.filter((f) => f.nexappId !== nexappId),
  };
  writeState(next);
}

/**
 * Demo-only: seed a realistic starting state on first visit so every
 * section (requests / pending / contacts, shop + non-shop) is
 * populated. Idempotent — guarded by a one-shot flag. Safe to call
 * every mount.
 *
 * Seeded contacts:
 *   • Two inbound requests — one from a shop owner, one from a
 *     regular user, so the accept side shows both cases.
 *   • Three accepted friends — two with shops, one without, so the
 *     cart-affordance / chat-only distinction is visible in the list.
 */
export function seedDemoInboundIfFirstVisit(): void {
  const ls = safeLS();
  if (!ls) return;
  try {
    if (ls.getItem(SEED_FLAG_KEY) === '1') return;
    ls.setItem(SEED_FLAG_KEY, '1');
  } catch {
    return;
  }
  const state = readState();
  const now = Date.now();
  const H = 60 * 60 * 1000;

  const inboundSeed: Sample2FriendRequestInbound[] = [
    {
      id: `in_seed_shop_${now}`,
      fromNexappId: '@nx-steelwrx',
      fromDisplayName: 'Steel Works Supplies',
      receivedAt: now - 6 * H,
      expiresAt: now + 66 * H,
      note: 'We stock the gear you lot run through — worth connecting.',
      hasShop: true,
      shopName: 'Steel Works Supplies',
      shopHref: '/link-page/sample-2',
    },
    {
      id: `in_seed_fan_${now}`,
      fromNexappId: '@nx-boss42',
      fromDisplayName: 'Boss Fan 42',
      receivedAt: now - 24 * H,
      expiresAt: now + 48 * H,
      note: 'Saw your drop — would love to connect.',
    },
  ];

  const friendsSeed: Sample2Friend[] = [
    {
      nexappId: '@nx-ridgebelt',
      displayName: 'Ridge Belt Co.',
      connectedAt: now - 5 * 24 * H,
      hasShop: true,
      shopName: 'Ridge Belt Co.',
      shopHref: '/link-page/sample-2',
    },
    {
      nexappId: '@nx-hightower',
      displayName: 'High Tower Rigging',
      connectedAt: now - 2 * 24 * H,
      hasShop: true,
      shopName: 'High Tower Rigging',
      shopHref: '/link-page/sample-2',
    },
    {
      nexappId: '@nx-jess_m',
      displayName: 'Jess M.',
      connectedAt: now - 8 * H,
      hasShop: false,
    },
  ];

  writeState({
    ...state,
    inbound: [...state.inbound, ...inboundSeed],
    friends: [...state.friends, ...friendsSeed],
  });

  // Seed an "Invited by X Rated Boss" attribution so the chat-footer
  // strip is visible from the first page load of the demo. Mirrors the
  // real-product flow where a signup via `?ref=<nexappId>` records the
  // inviter. First-writer-wins, so this will NOT overwrite a value a
  // previous accepted invite already recorded.
  setInvitedBy({
    nexappId: '@nx-xrb01',
    displayName: 'X Rated Boss',
    hasShop: true,
    shopName: 'X Rated Boss',
    shopHref: '/link-page/sample-2',
    at: Date.now(),
  });
}

export function subscribeFriends(fn: () => void): () => void {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) fn();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    listeners.delete(fn);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

/**
 * Format a remaining-time countdown for pending requests.
 *   > 1h     → "71h left"
 *   ≥ 1m    → "47m left"
 *   < 1m    → "<1m left"
 *   ≤ 0ms   → "expired"
 */
export function formatRemaining(expiresAt: number, now: number = Date.now()): string {
  const diff = expiresAt - now;
  if (diff <= 0) return 'expired';
  const hours = Math.floor(diff / (60 * 60 * 1000));
  if (hours >= 1) return `${hours}h left`;
  const minutes = Math.floor(diff / (60 * 1000));
  if (minutes >= 1) return `${minutes}m left`;
  return '<1m left';
}

// ─── Invited-by attribution ────────────────────────────────────────

function normaliseInvitedBy(raw: unknown): Sample2InvitedBy | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Sample2InvitedBy>;
  if (typeof r.nexappId !== 'string' || typeof r.at !== 'number') return null;
  return {
    nexappId: r.nexappId,
    displayName: typeof r.displayName === 'string' ? r.displayName : undefined,
    hasShop: typeof r.hasShop === 'boolean' ? r.hasShop : undefined,
    shopName: typeof r.shopName === 'string' ? r.shopName : undefined,
    shopHref: typeof r.shopHref === 'string' ? r.shopHref : undefined,
    at: r.at,
  };
}

/**
 * Read the "invited by" attribution, or null if none / if the viewer
 * has dismissed the strip. Paranoia-guard: if the attribution points
 * at the viewer's own nexapp ID, we treat it as absent.
 */
export function loadInvitedBy(): Sample2InvitedBy | null {
  const ls = safeLS();
  if (!ls) return null;
  try {
    if (ls.getItem(INVITED_BY_DISMISS_KEY) === '1') return null;
    const raw = ls.getItem(INVITED_BY_KEY);
    if (!raw) return null;
    const entry = normaliseInvitedBy(JSON.parse(raw));
    if (!entry) return null;
    const me = readState().me.nexappId;
    if (entry.nexappId === me) return null;
    return entry;
  } catch {
    return null;
  }
}

/**
 * First-writer-wins. If an attribution is already recorded, the call
 * is a no-op. Clears the dismissed flag ONLY if there was no prior
 * attribution — a user who dismissed their original inviter shouldn't
 * get a fresh strip the moment they accept another invite.
 */
export function setInvitedBy(entry: Sample2InvitedBy): void {
  const ls = safeLS();
  if (!ls) return;
  try {
    if (ls.getItem(INVITED_BY_KEY)) return;
    ls.setItem(INVITED_BY_KEY, JSON.stringify(entry));
    emitInvitedBy();
  } catch {
    /* ignore quota — demo only */
  }
}

/** Hide the strip. Sticky: survives reload. */
export function dismissInvitedBy(): void {
  const ls = safeLS();
  if (!ls) return;
  try {
    ls.setItem(INVITED_BY_DISMISS_KEY, '1');
    emitInvitedBy();
  } catch {
    /* ignore */
  }
}

export function subscribeInvitedBy(fn: () => void): () => void {
  invitedByListeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === INVITED_BY_KEY || e.key === INVITED_BY_DISMISS_KEY) fn();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    invitedByListeners.delete(fn);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}
