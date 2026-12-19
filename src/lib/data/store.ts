/**
 * NEX data store — in-process + JSON file persistence for development.
 *
 * ARCHITECTURAL NOTE
 * This file is the ONLY place that knows how data is persisted. All callers
 * go through the exported functions below. When the Supabase gate is cleared
 * (canonical ref verified per nexapp governance), swap this file for a
 * Supabase-backed implementation with the same signatures. Do NOT create a
 * second Supabase project.
 *
 * Migration files live in /migrations for local review only — they are not
 * applied to any live database by this code.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type {
  Basket,
  BasketItem,
  ContactInvitation,
  Conversation,
  Message,
  NexUser,
  Product,
  QuoteCustomer,
  QuoteItemSnapshot,
  QuoteRequest,
  QuoteRequestStatus,
  Session,
  ShopSubscription,
} from '../types';
import { claimedPublicId, guestPublicId, internalId, rid } from '../ids';
import {
  sanitiseRestoredSubscription,
  sanitiseInMemorySubscriptionsForPersist,
} from '../billing/restore-policy';
import { isReservedSlug } from '../slug/reserved';
import { withSlugClaimLock } from '../slug/claim-mutex';

interface Store {
  users: Record<string, NexUser>;
  sessions: Record<string, Session>;
  conversations: Record<string, Conversation>;
  messages: Record<string, Message>;
  products: Record<string, Product>;
  subscriptions: Record<string, ShopSubscription>; // keyed by userId
  /** Baskets keyed by `${ownerUserId}:${visitorUserId}`. */
  baskets: Record<string, Basket>;
  /** Quote requests keyed by quote.id. */
  quotes: Record<string, QuoteRequest>;
  /** Contact invitations keyed by invitation.id. Direction-sensitive. */
  contactInvitations: Record<string, ContactInvitation>;
}

function basketKey(ownerUserId: string, visitorUserId: string): string {
  return `${ownerUserId}:${visitorUserId}`;
}

const DATA_FILE = path.join(process.cwd(), 'data', 'store.json');

// Module-level singleton. Shared across the Next.js dev server process.
let store: Store | null = null;
let loadPromise: Promise<Store> | null = null;

/**
 * CC-W3-1 Option C restore wrapper. For each on-disk subscription row:
 *  - Well-formed Free rows are passed through.
 *  - Paid-looking rows are rewritten to Free non-entitled; a diagnostic
 *    is logged naming the userId and the rejected fields.
 *  - Malformed rows are dropped with a diagnostic.
 * The policy is pure — see `sanitiseRestoredSubscription`.
 */
function restoreSubscriptions(
  raw: Record<string, ShopSubscription> | undefined,
): Record<string, ShopSubscription> {
  const out: Record<string, ShopSubscription> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [userIdKey, row] of Object.entries(raw)) {
    const { row: safe, diagnostic } = sanitiseRestoredSubscription(userIdKey, row);
    if (diagnostic) {
      // Fail-closed diagnostic: never silent. One line per rejection so
      // an operator reading dev-server logs can tell exactly which user
      // downgraded on boot and which disk-side fields were suspect.
      // eslint-disable-next-line no-console
      console.warn(
        `[CC-W3-1] restore rejected subscription for user=${diagnostic.userId}: ${diagnostic.reason} rejectedFields=${JSON.stringify(diagnostic.rejected ?? {})}`,
      );
    }
    if (safe) out[safe.userId] = safe;
  }
  return out;
}

function emptyStore(): Store {
  return {
    users: {},
    sessions: {},
    conversations: {},
    messages: {},
    products: {},
    subscriptions: {},
    baskets: {},
    quotes: {},
    contactInvitations: {},
  };
}

async function load(): Promise<Store> {
  if (store) return store;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const raw = await fs.readFile(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<Store>;
      // Forward-compatible normalisation: older store.json files may
      // lack newer top-level buckets. Fill in missing ones rather than
      // crashing.
      store = {
        users: parsed.users ?? {},
        sessions: parsed.sessions ?? {},
        conversations: parsed.conversations ?? {},
        messages: parsed.messages ?? {},
        products: parsed.products ?? {},
        // CC-W3-1 Option C (owner-sealed 2026-12-19): never trust a
        // persisted paid-looking row. Every subscription row passes
        // through `sanitiseRestoredSubscription` before entering memory.
        // Paid-looking inputs are rewritten to Free non-entitled and a
        // diagnostic is logged (NOT silent). See
        // `src/lib/billing/restore-policy.ts` for the exact policy.
        subscriptions: restoreSubscriptions(parsed.subscriptions),
        baskets: parsed.baskets ?? {},
        quotes: parsed.quotes ?? {},
        contactInvitations: parsed.contactInvitations ?? {},
      };
      migrateLegacyContactPointers(store);
      dropRemovedDemoUsers(store);
      upgradeAlexDemo(store);
    } catch {
      store = emptyStore();
      await seed(store);
    }
    return store;
  })();
  return loadPromise;
}

/**
 * One-shot cleanup: the owner removed the demo "maya" account; purge any
 * residual rows (user, their sessions, conversations, messages, contact
 * invitations, baskets) from on-disk stores that were written before the
 * seed was changed. Idempotent — subsequent boots are no-ops.
 *
 * Why this lives here rather than being done "manually in store.json":
 * the dev server keeps the store in memory, so any disk edit while the
 * server is running gets overwritten on the next persistSoon(). Running
 * this on load() guarantees the removal lands on the very next cold boot
 * and is immediately persisted back to disk.
 */
function dropRemovedDemoUsers(s: Store): void {
  const removedSlugs = new Set(['maya']);
  const removedNexIds = new Set(['NX-100002']);
  const victims: string[] = [];
  for (const [id, u] of Object.entries(s.users)) {
    if ((u.slug && removedSlugs.has(u.slug)) || removedNexIds.has(u.nexId)) {
      victims.push(id);
    }
  }
  if (victims.length === 0) return;
  const victimSet = new Set(victims);
  for (const id of victims) delete s.users[id];
  for (const [sid, sess] of Object.entries(s.sessions)) {
    if (victimSet.has(sess.userId)) delete s.sessions[sid];
  }
  for (const [cid, c] of Object.entries(s.conversations)) {
    if (victimSet.has(c.ownerUserId) || victimSet.has(c.visitorUserId)) delete s.conversations[cid];
  }
  for (const [mid, m] of Object.entries(s.messages)) {
    if (!s.conversations[m.conversationId]) delete s.messages[mid];
  }
  for (const [iid, inv] of Object.entries(s.contactInvitations)) {
    if (victimSet.has(inv.requesterUserId) || victimSet.has(inv.recipientUserId)) delete s.contactInvitations[iid];
  }
  for (const [bid, b] of Object.entries(s.baskets)) {
    if (victimSet.has(b.ownerUserId) || victimSet.has(b.visitorUserId)) delete s.baskets[bid];
  }
  void persistSoon();
}

/**
 * Idempotent upgrade for the seeded Alex demo account. When the seed is
 * extended with new default fields (preset avatar, mock socials, etc.)
 * existing dev stores still hold the older row, so re-reading the
 * updated seed on cold boot is not enough — we patch in place. Only
 * fills FIELDS that are currently null/missing, so a user-chosen
 * profile image or real socials are never overwritten.
 */
function upgradeAlexDemo(s: Store): void {
  let changed = false;
  for (const u of Object.values(s.users)) {
    if (u.slug !== 'alex' || u.nexId !== 'NX-100001') continue;
    if (u.profileImage == null) {
      u.profileImage = 'preset:nex-01';
      changed = true;
    }
    if (u.socials == null) {
      u.socials = {
        instagram: 'https://instagram.com/alex.rivera.furniture',
        tiktok: 'https://tiktok.com/@alex.rivera.furniture',
        x: 'https://x.com/alexrivera',
        facebook: 'https://facebook.com/alex.rivera.furniture',
        youtube: 'https://youtube.com/@alexrivera',
      };
      changed = true;
    }
  }
  if (changed) void persistSoon();
}

/**
 * Dev-only escape hatch for smoke harnesses. Returns the live in-memory
 * Store so a test can write synthetic rows directly. Must never be used by
 * production handlers — the prefix is a reminder, not a guard.
 */
export async function __unsafe_loadStore(): Promise<Store> {
  return load();
}

/** Persist the store immediately — only for smoke harness cleanup. */
export async function __unsafe_persistSoon(): Promise<void> {
  return persistSoon();
}

let writeTimer: NodeJS.Timeout | null = null;
async function persistSoon(): Promise<void> {
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = setTimeout(async () => {
    if (!store) return;
    try {
      // CC-W3-1 persist-boundary sanitiser (owner-sealed 2026-12-19).
      // Demote any paid-looking in-memory subscription row before it can
      // reach disk. This mirrors the Option C restore guarantee at the
      // write boundary — closing the escape hatch where ordinary code
      // (or future code) could use __unsafe_loadStore to inject a paid
      // row into `store.subscriptions`. Every demotion logs a loud
      // diagnostic naming the userId + the rejected fields so an
      // operator can trace the origin.
      const demotions = sanitiseInMemorySubscriptionsForPersist(store.subscriptions);
      for (const d of demotions) {
        console.error(
          `[CC-W3-1] persist sanitiser demoted paid-looking subscription for user=${d.userId} rejectedFields=${JSON.stringify(d.rejected ?? {})}`,
        );
      }
      await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
      await fs.writeFile(DATA_FILE, JSON.stringify(store, null, 2), 'utf8');
    } catch {
      // Best-effort — dev persistence only.
    }
  }, 50);
}

// ---------------------------------------------------------------------------
// Seed: one demo claimed user so share-link journeys work out of the box.
// ---------------------------------------------------------------------------
async function seed(s: Store): Promise<void> {
  const now = new Date().toISOString();
  const alex: NexUser = {
    id: internalId(),
    nexId: 'NX-100001',
    slug: 'alex',
    state: 'claimed',
    displayName: 'Alex Rivera',
    country: 'GB',
    currencyPref: 'GBP',
    // Alex uses one of the free photo presets until he uploads his own.
    // The `preset:` prefix is resolved by UserAvatar / Avatar to the
    // shipped PNG at /public/avatar-presets/av1.png.
    profileImage: 'preset:nex-01',
    about: 'Furniture maker in Bristol. Message me to commission a piece.',
    location: { city: 'Bristol', region: 'England', enabled: true },
    hideOnline: false,
    // Mock social links so the SocialIconRow is visible on the demo
    // profile. These are display-only URLs — no fetch / iframe / OAuth.
    socials: {
      instagram: 'https://instagram.com/alex.rivera.furniture',
      tiktok: 'https://tiktok.com/@alex.rivera.furniture',
      x: 'https://x.com/alexrivera',
      facebook: 'https://facebook.com/alex.rivera.furniture',
      youtube: 'https://youtube.com/@alexrivera',
    },
    createdAt: now,
    lastSeenAt: now,
  };
  s.users[alex.id] = alex;

  // CC-W3-1 seed-data note (owner-sealed 2026-12-19): this is a
  // DEVELOPMENT FIXTURE row. The shape is deliberately Free + non-
  // entitled — planId:'free', status:'none', billingActive:false — so
  // that the seed cannot grant paid entitlement under any code path.
  // We write it directly (bypassing `ensureFreeSubscription`) only
  // because `load()` is the one place the store is being bootstrapped
  // from empty; there is no "already exists" branch to protect here.
  // Do NOT elevate this row to a paid planId or set billingActive:true
  // — the fail-closed restore policy would demote it on next boot
  // anyway, and that would be the correct outcome.
  s.subscriptions[alex.id] = {
    userId: alex.id,
    planId: 'free',
    market: null,
    status: 'none',
    billingActive: false,
  };

  // Seed demo products for Alex with variants + specs + condition + SKU so
  // the quote-request flow has something real to configure against.
  const products: Array<Omit<Product, 'id' | 'createdAt' | 'updatedAt'>> = [
    {
      shopUserId: alex.id,
      name: 'Oak side table',
      description: 'Hand-finished solid oak side table. Finished in matt beeswax.',
      priceMinor: 18900,
      currency: 'GBP',
      images: [],
      published: true,
      sku: 'OST-045',
      condition: 'new',
      specifications: [
        { label: 'Height', value: '45 cm' },
        { label: 'Diameter', value: '38 cm' },
        { label: 'Material', value: 'Solid oak' },
        { label: 'Finish', value: 'Matt beeswax' },
      ],
      variants: [
        { id: 'ost-oak-natural', label: 'Oak · Natural', attributes: [{ name: 'Finish', value: 'Natural' }] },
        { id: 'ost-oak-smoked', label: 'Oak · Smoked', attributes: [{ name: 'Finish', value: 'Smoked' }], priceMinor: 20900 },
      ],
    },
    {
      shopUserId: alex.id,
      name: 'Walnut shelf',
      description: 'Floating walnut shelf, finished edges, concealed brackets included.',
      priceMinor: 12500,
      currency: 'GBP',
      images: [],
      published: true,
      sku: 'WSH-080',
      condition: 'new',
      specifications: [
        { label: 'Length', value: '80 cm' },
        { label: 'Depth', value: '22 cm' },
        { label: 'Thickness', value: '3 cm' },
        { label: 'Material', value: 'American black walnut' },
      ],
      variants: [
        { id: 'wsh-80', label: '80 cm', attributes: [{ name: 'Length', value: '80 cm' }] },
        { id: 'wsh-120', label: '120 cm', attributes: [{ name: 'Length', value: '120 cm' }], priceMinor: 16900, sku: 'WSH-120' },
      ],
    },
  ];
  for (const p of products) {
    const id = rid();
    s.products[id] = { ...p, id, createdAt: now, updatedAt: now };
  }
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------
/**
 * Photo-preset ids assigned to brand-new free guest accounts so they
 * never start with the plain initials tile. These mirror the `nex-01..06`
 * entries in `src/lib/avatars.tsx`; the user can change / remove it at
 * any time from the avatar picker. Kept as a local const (rather than an
 * import from `avatars.tsx`) so this server module stays free of any
 * React / JSX dependency.
 */
const DEFAULT_PHOTO_PRESET_IDS = [
  'nex-01', 'nex-02', 'nex-03', 'nex-04', 'nex-05', 'nex-06',
] as const;

function pickDefaultPresetRef(): string {
  const i = Math.floor(Math.random() * DEFAULT_PHOTO_PRESET_IDS.length);
  return `preset:${DEFAULT_PHOTO_PRESET_IDS[i]!}`;
}

export async function createGuestUser(): Promise<NexUser> {
  const s = await load();
  const now = new Date().toISOString();
  let nexId = guestPublicId();
  // Uniqueness: handful of retries.
  let tries = 0;
  while (Object.values(s.users).some((u) => u.nexId === nexId) && tries < 8) {
    nexId = guestPublicId();
    tries++;
  }
  const u: NexUser = {
    id: internalId(),
    nexId,
    slug: null,
    state: 'guest',
    displayName: 'NEX Guest',
    country: null,
    currencyPref: 'GBP',
    // New free accounts get a random photo preset so they always have a
    // recognisable avatar until they upload or pick their own.
    profileImage: pickDefaultPresetRef(),
    about: null,
    location: null,
    hideOnline: false,
    createdAt: now,
    lastSeenAt: now,
  };
  s.users[u.id] = u;
  void persistSoon();
  return u;
}

export async function getUser(id: string): Promise<NexUser | null> {
  const s = await load();
  return s.users[id] ?? null;
}

export async function getUserBySlug(slug: string): Promise<NexUser | null> {
  const s = await load();
  return Object.values(s.users).find((u) => u.slug === slug) ?? null;
}

export async function touchUser(id: string): Promise<void> {
  const s = await load();
  const u = s.users[id];
  if (u) {
    u.lastSeenAt = new Date().toISOString();
    void persistSoon();
  }
}

export async function updateUser(id: string, patch: Partial<NexUser>): Promise<NexUser | null> {
  const s = await load();
  const u = s.users[id];
  if (!u) return null;
  const next = { ...u, ...patch };
  s.users[id] = next;
  void persistSoon();
  return next;
}

// ---------------------------------------------------------------------------
// Contacts — mutual-consent invitations. Source of truth is a top-level
// collection; the legacy NexUser.contacts field is read-only history
// migrated into accepted rows on first load.
// ---------------------------------------------------------------------------

/**
 * One-shot migration: any ContactLink[] still present on user records is
 * converted into "accepted" invitations in the new collection. Idempotent:
 * links that already resolve to an existing invitation are skipped, and
 * the field is cleared after migration so subsequent loads are no-ops.
 */
function migrateLegacyContactPointers(s: Store): void {
  let changed = false;
  for (const user of Object.values(s.users)) {
    const legacy = user.contacts;
    if (!legacy || legacy.length === 0) continue;
    for (const link of legacy) {
      if (!s.users[link.userId]) continue;
      const already = Object.values(s.contactInvitations).some(
        (inv) => isBetween(inv, user.id, link.userId)
      );
      if (already) continue;
      const inv: ContactInvitation = {
        id: rid(),
        requesterUserId: user.id,
        recipientUserId: link.userId,
        status: 'accepted',
        createdAt: link.addedAt,
        acceptedAt: link.addedAt,
      };
      s.contactInvitations[inv.id] = inv;
      changed = true;
    }
    user.contacts = [];
    changed = true;
  }
  if (changed) void persistSoon();
}

function isBetween(inv: ContactInvitation, a: string, b: string): boolean {
  return (inv.requesterUserId === a && inv.recipientUserId === b)
      || (inv.requesterUserId === b && inv.recipientUserId === a);
}

/** Pending invitations expire after 24h with no decision. */
const INVITATION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Mutates the store in place: any pending invitation whose expiresAt has
 * passed is flipped to status='expired'. Kept as a tombstone so the sender
 * can be shown "your request timed out" and a future re-send works via
 * addContact clearing the stale row first.
 */
function sweepExpiredInvitations(s: Store): boolean {
  const now = Date.now();
  let changed = false;
  for (const inv of Object.values(s.contactInvitations)) {
    if (inv.status !== 'pending') continue;
    const exp = inv.expiresAt
      ? Date.parse(inv.expiresAt)
      : Date.parse(inv.createdAt) + INVITATION_TTL_MS;
    if (Number.isFinite(exp) && exp <= now) {
      inv.status = 'expired';
      changed = true;
    }
  }
  if (changed) void persistSoon();
  return changed;
}

/** Case-insensitive NEX-ID lookup. Returns null for unknown codes. */
export async function findUserByNexId(nexId: string): Promise<NexUser | null> {
  const s = await load();
  const needle = nexId.trim().toUpperCase();
  if (!needle) return null;
  return Object.values(s.users).find((u) => u.nexId.toUpperCase() === needle) ?? null;
}

/** Any invitation (pending or accepted) between the two users, either direction. */
export async function findContactInvitationBetween(a: string, b: string): Promise<ContactInvitation | null> {
  const s = await load();
  return Object.values(s.contactInvitations).find((inv) => isBetween(inv, a, b)) ?? null;
}

/** Is there a conversation flagged 'blocked' between these two users (either direction)? */
function isBlockedBetween(s: Store, a: string, b: string): boolean {
  return Object.values(s.conversations).some(
    (c) => c.status === 'blocked'
      && ((c.ownerUserId === a && c.visitorUserId === b) || (c.ownerUserId === b && c.visitorUserId === a))
  );
}

/**
 * Accepted contacts for a user, in either direction. Returned with the
 * counterparty NexUser resolved and the invitation record attached so
 * callers can show acceptedAt timestamps.
 */
export async function listContacts(userId: string): Promise<Array<{ invitation: ContactInvitation; user: NexUser }>> {
  const s = await load();
  sweepExpiredInvitations(s);
  const out: Array<{ invitation: ContactInvitation; user: NexUser }> = [];
  for (const inv of Object.values(s.contactInvitations)) {
    if (inv.status !== 'accepted') continue;
    const otherId = inv.requesterUserId === userId
      ? inv.recipientUserId
      : inv.recipientUserId === userId ? inv.requesterUserId : null;
    if (!otherId) continue;
    const other = s.users[otherId];
    if (!other) continue;
    out.push({ invitation: inv, user: other });
  }
  out.sort((a, b) => (b.invitation.acceptedAt ?? b.invitation.createdAt)
    .localeCompare(a.invitation.acceptedAt ?? a.invitation.createdAt));
  return out;
}

/** Incoming pending invitations — where this user is the recipient. */
export async function listIncomingContactRequests(userId: string): Promise<Array<{ invitation: ContactInvitation; requester: NexUser }>> {
  const s = await load();
  sweepExpiredInvitations(s);
  const out: Array<{ invitation: ContactInvitation; requester: NexUser }> = [];
  for (const inv of Object.values(s.contactInvitations)) {
    if (inv.status !== 'pending') continue;
    if (inv.recipientUserId !== userId) continue;
    const requester = s.users[inv.requesterUserId];
    if (!requester) continue;
    out.push({ invitation: inv, requester });
  }
  out.sort((a, b) => b.invitation.createdAt.localeCompare(a.invitation.createdAt));
  return out;
}

/**
 * Outgoing invitations this user has sent — includes pending (awaiting a
 * decision), rejected (tombstone so sender can be shown "declined") and
 * expired (same semantics after 24h). Accepted invitations are reached via
 * listContacts. Callers filter by status if they only want pending.
 */
export async function listOutgoingContactRequests(userId: string): Promise<Array<{ invitation: ContactInvitation; recipient: NexUser }>> {
  const s = await load();
  sweepExpiredInvitations(s);
  const out: Array<{ invitation: ContactInvitation; recipient: NexUser }> = [];
  for (const inv of Object.values(s.contactInvitations)) {
    if (inv.requesterUserId !== userId) continue;
    if (inv.status !== 'pending' && inv.status !== 'rejected' && inv.status !== 'expired') continue;
    const recipient = s.users[inv.recipientUserId];
    if (!recipient) continue;
    out.push({ invitation: inv, recipient });
  }
  out.sort((a, b) => b.invitation.createdAt.localeCompare(a.invitation.createdAt));
  return out;
}

export type AddContactOutcome =
  | { ok: true; outcome: 'invitation_sent' | 'auto_accepted' | 'already_pending' | 'already_contacts'; invitation: ContactInvitation; user: NexUser };

export type AddContactError =
  | { ok: false; error: 'self' | 'not_found' | 'user_missing' | 'blocked' };

/**
 * Preserves the Stage 1 name but now creates a PENDING invitation rather
 * than a one-way save. Returns the resolved counterparty user so the UI
 * can show a confirmation. Idempotent in both directions:
 *   - Already-accepted → no-op, reports 'already_contacts'
 *   - Pending in same direction → no-op, reports 'already_pending'
 *   - Pending in reverse direction → auto-accepts (both sides wanted this),
 *     reports 'auto_accepted'
 *   - Blocked conversation exists either way → refuses with 'blocked'
 */
export async function addContact(userId: string, targetUserId: string): Promise<AddContactOutcome | AddContactError> {
  if (userId === targetUserId) return { ok: false, error: 'self' };
  const s = await load();
  sweepExpiredInvitations(s);
  const me = s.users[userId];
  if (!me) return { ok: false, error: 'user_missing' };
  const target = s.users[targetUserId];
  if (!target) return { ok: false, error: 'not_found' };
  if (isBlockedBetween(s, userId, targetUserId)) return { ok: false, error: 'blocked' };

  const existing = Object.values(s.contactInvitations).find((inv) => isBetween(inv, userId, targetUserId));
  if (existing) {
    if (existing.status === 'accepted') {
      return { ok: true, outcome: 'already_contacts', invitation: existing, user: target };
    }
    if (existing.status === 'pending') {
      if (existing.requesterUserId === userId) {
        // Same direction already pending — no state change.
        return { ok: true, outcome: 'already_pending', invitation: existing, user: target };
      }
      // Reverse pending — the other side already asked, we're accepting.
      existing.status = 'accepted';
      existing.acceptedAt = new Date().toISOString();
      void persistSoon();
      return { ok: true, outcome: 'auto_accepted', invitation: existing, user: target };
    }
    // Tombstones (rejected / expired) — clear before creating a fresh request,
    // regardless of who the earlier requester was. This lets the sender retry
    // after a decline or timeout without a dead row blocking the lookup.
    delete s.contactInvitations[existing.id];
  }

  const now = new Date();
  const inv: ContactInvitation = {
    id: rid(),
    requesterUserId: userId,
    recipientUserId: targetUserId,
    status: 'pending',
    createdAt: now.toISOString(),
    acceptedAt: null,
    expiresAt: new Date(now.getTime() + INVITATION_TTL_MS).toISOString(),
  };
  s.contactInvitations[inv.id] = inv;
  void persistSoon();
  return { ok: true, outcome: 'invitation_sent', invitation: inv, user: target };
}

/**
 * Remove any contact link between the two users regardless of direction
 * or status. Handles:
 *   - accepted contact removal (either side)
 *   - cancellation of own pending outgoing request
 *   - rejection equivalent of pending incoming (callers normally use
 *     declineContactRequest for clarity, but this is safe either way).
 */
export async function removeContact(userId: string, targetUserId: string): Promise<boolean> {
  const s = await load();
  let removed = false;
  for (const [id, inv] of Object.entries(s.contactInvitations)) {
    if (isBetween(inv, userId, targetUserId)) {
      delete s.contactInvitations[id];
      removed = true;
    }
  }
  if (removed) void persistSoon();
  return removed;
}

/** Recipient accepts — flips pending → accepted. Requester cannot accept their own. */
export async function acceptContactRequest(invitationId: string, byUserId: string): Promise<
  | { ok: true; invitation: ContactInvitation; requester: NexUser }
  | { ok: false; error: 'not_found' | 'not_recipient' | 'not_pending' | 'user_missing' | 'expired' }
> {
  const s = await load();
  sweepExpiredInvitations(s);
  const inv = s.contactInvitations[invitationId];
  if (!inv) return { ok: false, error: 'not_found' };
  if (inv.recipientUserId !== byUserId) return { ok: false, error: 'not_recipient' };
  if (inv.status === 'expired') return { ok: false, error: 'expired' };
  if (inv.status !== 'pending') return { ok: false, error: 'not_pending' };
  const requester = s.users[inv.requesterUserId];
  if (!requester) return { ok: false, error: 'user_missing' };
  inv.status = 'accepted';
  inv.acceptedAt = new Date().toISOString();
  void persistSoon();
  return { ok: true, invitation: inv, requester };
}

/**
 * Recipient rejects — row is kept as a tombstone (status='rejected' +
 * rejectedAt) so the sender's ContactsDrawer can display "declined" and
 * the conversation can carry a `[CONNECTION_STATUS]` bubble. A future
 * re-send is still allowed: addContact() clears any rejected/expired row
 * for the same pair before creating a new pending.
 */
export async function rejectContactRequest(invitationId: string, byUserId: string): Promise<
  | { ok: true; invitation: ContactInvitation; requester: NexUser }
  | { ok: false; error: 'not_found' | 'not_recipient' | 'not_pending' | 'user_missing' }
> {
  const s = await load();
  sweepExpiredInvitations(s);
  const inv = s.contactInvitations[invitationId];
  if (!inv) return { ok: false, error: 'not_found' };
  if (inv.recipientUserId !== byUserId) return { ok: false, error: 'not_recipient' };
  if (inv.status !== 'pending') return { ok: false, error: 'not_pending' };
  const requester = s.users[inv.requesterUserId];
  if (!requester) return { ok: false, error: 'user_missing' };
  inv.status = 'rejected';
  inv.rejectedAt = new Date().toISOString();
  void persistSoon();
  return { ok: true, invitation: inv, requester };
}

/**
 * Patch the editable profile fields on a claimed user. NEVER touches
 * identity-defining fields (id, nexId, slug, state, guestLineageNexId)
 * nor shop/billing fields. Caller must have verified the session
 * belongs to this user.
 */
export async function updateProfile(
  userId: string,
  patch: {
    displayName?: string;
    country?: string | null;
    phone?: string | null;
    about?: string | null;
    profileImage?: string | null;
    hideOnline?: boolean;
    socials?: NexUser['socials'];
    location?: NexUser['location'];
  }
): Promise<NexUser | null> {
  const s = await load();
  const u = s.users[userId];
  if (!u) return null;
  if (u.state !== 'claimed') return null; // guests claim via /api/claim, deleted cannot edit
  const next: NexUser = {
    ...u,
    displayName: patch.displayName ?? u.displayName,
    country: patch.country === undefined ? u.country : patch.country,
    phone: patch.phone === undefined ? (u.phone ?? null) : patch.phone,
    about: patch.about === undefined ? u.about : patch.about,
    profileImage: patch.profileImage === undefined ? u.profileImage : patch.profileImage,
    hideOnline: patch.hideOnline ?? u.hideOnline,
    socials: patch.socials === undefined ? (u.socials ?? null) : patch.socials,
    location: patch.location === undefined ? u.location : patch.location,
  };
  s.users[userId] = next;
  void persistSoon();
  return next;
}

export interface DeleteAccountReport {
  sessionsRevoked: number;
  productsDeleted: number;
  subscriptionsDeleted: number;
  basketsDeleted: number;
  invitationsDeleted: number;
  quotesAnonymised: number;
  conversationsRetained: number;
  messagesRetained: number;
}

/**
 * Permanently anonymise this user's account.
 *
 * What is removed (cannot be reconstructed afterwards):
 *   - Every active session (immediate revocation — next request will be
 *     unauthenticated and middleware will mint a fresh guest sid).
 *   - All products this user shops.
 *   - Their shop subscription.
 *   - All baskets where they are owner or visitor.
 *   - Every contact invitation touching them in either direction.
 *
 * What is retained but anonymised:
 *   - Quote requests where this user is the customer: fullName becomes
 *     "Deleted account"; email, phone, address are blanked. The quote
 *     snapshot (items/subtotal) is preserved because the counter-party
 *     business may still need the record for their own purposes.
 *
 * What is kept intact:
 *   - Conversations and messages. The other party retains their copy of
 *     the history. The deleted user's name renders as "Deleted account"
 *     because the user row survives with state='deleted' + cleared PII.
 *
 * Caveat we DO NOT pretend to:
 *   - This function does not reach any backup store or externally cached
 *     copy. Callers must say so honestly in user-facing copy.
 *
 * Caller must have already verified that `userId` is the authenticated
 * session's owner.
 */
export async function deleteAccount(userId: string): Promise<DeleteAccountReport | null> {
  const s = await load();
  const u = s.users[userId];
  if (!u) return null;
  if (u.state === 'deleted') return null; // idempotent guard

  const report: DeleteAccountReport = {
    sessionsRevoked: 0,
    productsDeleted: 0,
    subscriptionsDeleted: 0,
    basketsDeleted: 0,
    invitationsDeleted: 0,
    quotesAnonymised: 0,
    conversationsRetained: 0,
    messagesRetained: 0,
  };

  // 1. Revoke every active session bound to this user.
  for (const [sid, sess] of Object.entries(s.sessions)) {
    if (sess.userId === userId) {
      delete s.sessions[sid];
      report.sessionsRevoked++;
    }
  }

  // 2. Delete products this user shops.
  for (const [pid, p] of Object.entries(s.products)) {
    if (p.shopUserId === userId) {
      delete s.products[pid];
      report.productsDeleted++;
    }
  }

  // 3. Delete subscription (keyed by userId directly).
  if (s.subscriptions[userId]) {
    delete s.subscriptions[userId];
    report.subscriptionsDeleted++;
  }

  // 4. Delete baskets referencing this user (either owner or visitor).
  //    Keys are `${ownerUserId}:${visitorUserId}`.
  for (const key of Object.keys(s.baskets)) {
    const parts = key.split(':');
    if (parts.length === 2 && (parts[0] === userId || parts[1] === userId)) {
      delete s.baskets[key];
      report.basketsDeleted++;
    }
  }

  // 5. Delete all contact invitations touching this user, either direction.
  for (const [id, inv] of Object.entries(s.contactInvitations)) {
    if (inv.requesterUserId === userId || inv.recipientUserId === userId) {
      delete s.contactInvitations[id];
      report.invitationsDeleted++;
    }
  }

  // 6. Anonymise quote request customer PII where this user is the customer.
  //    Business-side quote records are retained for the business's own history.
  for (const q of Object.values(s.quotes)) {
    if (q.visitorUserId === userId) {
      q.customer = {
        fullName: 'Deleted account',
        email: '',
        phone: '',
        address: { street: '', city: '', region: null, postcode: null, country: q.customer.address.country },
      };
      report.quotesAnonymised++;
    }
  }

  // 7. Conversations and messages are kept intact — count for the report.
  for (const c of Object.values(s.conversations)) {
    if (c.ownerUserId === userId || c.visitorUserId === userId) report.conversationsRetained++;
  }
  for (const m of Object.values(s.messages)) {
    if (m.senderUserId === userId) report.messagesRetained++;
  }

  // 8. Anonymise the user row itself. Keep the id so foreign references
  //    (conversations.ownerUserId, messages.senderUserId, quotes.*) still
  //    resolve to a row that renders as "Deleted account".
  const retiredNexId = `DEL-${u.id.slice(0, 6).toUpperCase()}`;
  s.users[userId] = {
    id: u.id,
    nexId: retiredNexId,
    slug: null,                 // release the handle
    state: 'deleted',
    displayName: 'Deleted account',
    country: null,
    phone: null,
    currencyPref: u.currencyPref, // harmless; not PII
    profileImage: null,
    about: null,
    location: null,
    hideOnline: true,
    createdAt: u.createdAt,
    lastSeenAt: new Date().toISOString(),
    guestLineageNexId: undefined,
    savedQuoteDetails: null,
    contacts: [],
  };

  void persistSoon();
  return report;
}

export async function claimGuest(
  guestId: string,
  input: {
    displayName: string;
    slug: string;
    country?: string | null;
    about?: string | null;
    /**
     * Legal acceptance fields. All four must be present — the caller
     * (/api/claim) is responsible for sourcing the version strings from
     * `src/lib/legal/versions.ts`, the timestamp from the server clock,
     * and the visitor id from the trusted session. This function does
     * NOT validate those values beyond "they were supplied"; it is the
     * store sink, not the policy enforcer.
     */
    acceptedTermsVersion: string;
    acceptedPrivacyVersion: string;
    acceptedAt: string;
    acceptedFromVisitorId: string;
  }
): Promise<NexUser | null> {
  // The whole check-and-write runs under the slug-claim mutex. Node
  // already serialises the current body (there is no `await` between
  // the uniqueness check and the write), but the explicit lock pins
  // that guarantee against future refactors that add an await and
  // against two callers racing on the SAME slug — see
  // `src/lib/slug/claim-mutex.ts` for the honest multi-process limit.
  return withSlugClaimLock(async () => {
    const s = await load();
    const u = s.users[guestId];
    if (!u || u.state !== 'guest') return null;
    // Reserved-slug check — defence in depth. The /api/claim Zod
    // validator rejects reserved names up front with a friendly error;
    // this second check guarantees that no other caller (future
    // migration script, dev harness, internal utility) can plant a
    // reserved slug on a user row.
    if (isReservedSlug(input.slug)) throw new Error('slug_reserved');
    const slugTaken = Object.values(s.users).some((x) => x.slug === input.slug && x.id !== guestId);
    if (slugTaken) throw new Error('slug_taken');
    const next: NexUser = {
      ...u,
      state: 'claimed',
      displayName: input.displayName,
      slug: input.slug,
      country: input.country ?? u.country,
      about: input.about ?? u.about,
      guestLineageNexId: u.nexId,
      nexId: claimedPublicId(),
      acceptedTermsVersion: input.acceptedTermsVersion,
      acceptedPrivacyVersion: input.acceptedPrivacyVersion,
      acceptedAt: input.acceptedAt,
      acceptedFromVisitorId: input.acceptedFromVisitorId,
    };
    s.users[guestId] = next;
    void persistSoon();
    return next;
  });
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------
export async function getSession(sid: string): Promise<Session | null> {
  const s = await load();
  return s.sessions[sid] ?? null;
}

/**
 * Create a guest user + session bound to the given sid. Called by the
 * session module on first use of a sid minted by middleware.
 */
export async function createGuestUserForSid(sid: string): Promise<NexUser> {
  const s = await load();
  const existing = s.sessions[sid];
  if (existing) {
    const u = s.users[existing.userId];
    if (u) return u;
  }
  const user = await createGuestUser();
  const now = new Date().toISOString();
  s.sessions[sid] = { sid, userId: user.id, createdAt: now, lastSeenAt: now };
  void persistSoon();
  return user;
}

// ---------------------------------------------------------------------------
// Conversations + messages
// ---------------------------------------------------------------------------
export async function findOrCreateConversation(
  ownerUserId: string,
  visitorUserId: string,
  firstMessagePreview: string
): Promise<Conversation> {
  const s = await load();
  const existing = Object.values(s.conversations).find(
    (c) => c.ownerUserId === ownerUserId && c.visitorUserId === visitorUserId
  );
  if (existing) return existing;
  const now = new Date().toISOString();
  const c: Conversation = {
    id: rid(),
    ownerUserId,
    visitorUserId,
    status: 'pending',
    firstMessagePreview: firstMessagePreview.slice(0, 200),
    createdAt: now,
    updatedAt: now,
    lastMessageAt: now,
  };
  s.conversations[c.id] = c;
  void persistSoon();
  return c;
}

export async function listInbox(ownerUserId: string): Promise<Conversation[]> {
  const s = await load();
  return Object.values(s.conversations)
    .filter((c) => c.ownerUserId === ownerUserId)
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
}

export async function getConversation(id: string): Promise<Conversation | null> {
  const s = await load();
  return s.conversations[id] ?? null;
}

export async function updateConversationStatus(
  id: string,
  status: Conversation['status']
): Promise<Conversation | null> {
  const s = await load();
  const c = s.conversations[id];
  if (!c) return null;
  c.status = status;
  c.updatedAt = new Date().toISOString();
  void persistSoon();
  return c;
}

export async function addMessage(
  conversationId: string,
  senderUserId: string,
  body: string
): Promise<Message> {
  const s = await load();
  const now = new Date().toISOString();
  const m: Message = { id: rid(), conversationId, senderUserId, body, createdAt: now, readAt: null };
  s.messages[m.id] = m;
  const c = s.conversations[conversationId];
  if (c) {
    c.lastMessageAt = now;
    c.updatedAt = now;
  }
  void persistSoon();
  return m;
}

export async function listMessages(conversationId: string): Promise<Message[]> {
  const s = await load();
  return Object.values(s.messages)
    .filter((m) => m.conversationId === conversationId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

// ---------------------------------------------------------------------------
// Shop + subscriptions
// ---------------------------------------------------------------------------
export async function listProductsByShop(shopUserId: string, opts: { onlyPublished?: boolean } = {}): Promise<Product[]> {
  const s = await load();
  return Object.values(s.products)
    .filter((p) => p.shopUserId === shopUserId && (!opts.onlyPublished || p.published))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getProduct(id: string): Promise<Product | null> {
  const s = await load();
  return s.products[id] ?? null;
}

export async function createProduct(input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>): Promise<Product> {
  const s = await load();
  const now = new Date().toISOString();
  const p: Product = { ...input, id: rid(), createdAt: now, updatedAt: now };
  s.products[p.id] = p;
  void persistSoon();
  return p;
}

export async function updateProduct(id: string, patch: Partial<Product>): Promise<Product | null> {
  const s = await load();
  const p = s.products[id];
  if (!p) return null;
  const next = { ...p, ...patch, updatedAt: new Date().toISOString() };
  s.products[id] = next;
  void persistSoon();
  return next;
}

export async function deleteProduct(id: string): Promise<boolean> {
  const s = await load();
  if (!s.products[id]) return false;
  delete s.products[id];
  void persistSoon();
  return true;
}

/**
 * Cross-shop product listing for the promotional carousel and
 * the /offers "view all" page. Returns ONLY published products
 * with a non-zero discount percentage; eligibility (paid plan,
 * expiry, image presence) is decided by the caller so that the
 * same primitive serves the carousel and the view-all page
 * without duplicating filter logic.
 */
export async function listPublishedPromotionalProducts(): Promise<Product[]> {
  const s = await load();
  return Object.values(s.products).filter(
    (p) => p.published && (p.discountPct ?? 0) > 0,
  );
}

export async function getSubscription(userId: string): Promise<ShopSubscription | null> {
  const s = await load();
  return s.subscriptions[userId] ?? null;
}

/**
 * CC-W3-1 subscription write boundary — owner-sealed 2026-12-19.
 *
 * The previous general-purpose `setSubscription(sub)` export is REMOVED.
 * It accepted arbitrary `billingActive: true` without any verification,
 * which meant any application code reachable from a request path could
 * establish paid status. That is the vulnerability closed by this pass.
 *
 * Ordinary application code now has ONE way to write a subscription:
 * `ensureFreeSubscription(userId)`. It is strictly create-if-absent and
 * only ever writes a Free, non-entitled row. It never overwrites or
 * downgrades an existing row.
 *
 * There is intentionally NO exported function that writes
 * `billingActive: true`. A future paid-write path requires the gated
 * workstream documented below.
 *
 * ── Future paid-write seam (NOT IMPLEMENTED) ───────────────────────
 * A production paid-write boundary must be designed around:
 *   (a) the actual payment provider's cryptographic verification
 *       contract (webhook signature scheme, key rotation, timing-safe
 *       equality);
 *   (b) durable event identity + atomic replay protection (provider
 *       event id de-duplicated in a persistent store, not in memory);
 *   (c) verified subscription state (the row written reflects the
 *       provider's view, not the client's).
 * A generic NEX-owned HMAC secret is NOT sufficient — it only proves
 * that something holding the NEX secret signed the payload, not that
 * the payment provider confirmed anything. A TypeScript branded type
 * is NOT a security boundary either. Both are ergonomics on top of
 * the real boundary, which is the provider signature verifier.
 * When this workstream is authorised, the paid-write export MUST live
 * in `src/lib/billing/` behind a function whose only input is a
 * `BillingConfirmation` produced by that verifier, and this file will
 * expose a second module-private writer it calls. Until then, nothing
 * in the codebase can set `billingActive: true` at runtime.
 */
async function writeSubscriptionRow(sub: ShopSubscription): Promise<ShopSubscription> {
  const s = await load();
  s.subscriptions[sub.userId] = sub;
  void persistSoon();
  return sub;
}

export async function ensureFreeSubscription(userId: string): Promise<ShopSubscription> {
  const s = await load();
  const existing = s.subscriptions[userId];
  if (existing) {
    // Strictly create-if-absent. Return the existing row unchanged —
    // never overwrite, never downgrade. (If the row on disk looked
    // paid it has already been sanitised to Free non-entitled by the
    // restore boundary; by the time we see it here, it is safe.)
    return existing;
  }
  return writeSubscriptionRow({
    userId,
    planId: 'free',
    market: null,
    status: 'none',
    billingActive: false,
  });
}

// ---------------------------------------------------------------------------
// Baskets — per (owner, visitor). Server-authoritative; never trust client price.
// ---------------------------------------------------------------------------

/** Resolve the unit price + currency for a (product, variant) tuple, server-side. */
export function resolveUnitPrice(
  product: Product,
  variantId: string | null
): { priceMinor: number; currency: Product['currency'] } | null {
  if (!variantId) return { priceMinor: product.priceMinor, currency: product.currency };
  const v = (product.variants ?? []).find((x) => x.id === variantId);
  if (!v) return null;
  return { priceMinor: v.priceMinor ?? product.priceMinor, currency: product.currency };
}

export async function getBasket(ownerUserId: string, visitorUserId: string): Promise<Basket> {
  const s = await load();
  const key = basketKey(ownerUserId, visitorUserId);
  const existing = s.baskets[key];
  if (existing) return existing;
  const created: Basket = { ownerUserId, visitorUserId, items: [], updatedAt: new Date().toISOString() };
  s.baskets[key] = created;
  return created;
}

/** Add an item; merges with an existing line on the same (productId, variantId). */
export async function basketAddItem(
  ownerUserId: string,
  visitorUserId: string,
  productId: string,
  variantId: string | null,
  qty: number
): Promise<Basket | { error: 'product_not_found' | 'variant_not_found' | 'wrong_shop' | 'invalid_qty' }> {
  if (!Number.isFinite(qty) || qty < 1 || qty > 999) return { error: 'invalid_qty' };
  const s = await load();
  const p = s.products[productId];
  if (!p) return { error: 'product_not_found' };
  if (p.shopUserId !== ownerUserId) return { error: 'wrong_shop' };
  if (variantId) {
    const v = (p.variants ?? []).find((x) => x.id === variantId);
    if (!v) return { error: 'variant_not_found' };
  }
  const key = basketKey(ownerUserId, visitorUserId);
  const basket = s.baskets[key] ?? { ownerUserId, visitorUserId, items: [], updatedAt: new Date().toISOString() };
  const existing = basket.items.find((i) => i.productId === productId && i.variantId === variantId);
  if (existing) {
    existing.qty = Math.min(999, existing.qty + qty);
  } else {
    const item: BasketItem = { id: rid(), productId, variantId, qty };
    basket.items.push(item);
  }
  basket.updatedAt = new Date().toISOString();
  s.baskets[key] = basket;
  void persistSoon();
  return basket;
}

export async function basketUpdateQty(
  ownerUserId: string,
  visitorUserId: string,
  itemId: string,
  qty: number
): Promise<Basket | { error: 'not_found' | 'invalid_qty' }> {
  if (!Number.isFinite(qty) || qty < 1 || qty > 999) return { error: 'invalid_qty' };
  const s = await load();
  const key = basketKey(ownerUserId, visitorUserId);
  const basket = s.baskets[key];
  if (!basket) return { error: 'not_found' };
  const row = basket.items.find((i) => i.id === itemId);
  if (!row) return { error: 'not_found' };
  row.qty = qty;
  basket.updatedAt = new Date().toISOString();
  void persistSoon();
  return basket;
}

export async function basketRemoveItem(
  ownerUserId: string,
  visitorUserId: string,
  itemId: string
): Promise<Basket | { error: 'not_found' }> {
  const s = await load();
  const key = basketKey(ownerUserId, visitorUserId);
  const basket = s.baskets[key];
  if (!basket) return { error: 'not_found' };
  const before = basket.items.length;
  basket.items = basket.items.filter((i) => i.id !== itemId);
  if (basket.items.length === before) return { error: 'not_found' };
  basket.updatedAt = new Date().toISOString();
  void persistSoon();
  return basket;
}

export async function basketClear(ownerUserId: string, visitorUserId: string): Promise<void> {
  const s = await load();
  const key = basketKey(ownerUserId, visitorUserId);
  const basket = s.baskets[key];
  if (!basket) return;
  basket.items = [];
  basket.updatedAt = new Date().toISOString();
  void persistSoon();
}

// ---------------------------------------------------------------------------
// Quote requests — snapshot + idempotent create.
// ---------------------------------------------------------------------------

function quoteReference(): string {
  // Short, human-readable. Collisions caught at the uniqueness retry below.
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'QR-';
  for (let i = 0; i < 6; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

export interface CreateQuoteInput {
  ownerUserId: string;
  visitorUserId: string;
  customer: QuoteCustomer;
  customerMessage: string | null;
  idempotencyKey: string;
  /** Delivered message id + conversation id — created by the API route. */
  conversationId: string;
  messageId: string;
  /**
   * Line snapshots already resolved by the API from the live basket +
   * server-side price lookup. The caller does NOT trust client prices.
   */
  items: QuoteItemSnapshot[];
  subtotalMinor: number;
  currency: Product['currency'];
}

export async function findQuoteByIdempotencyKey(
  visitorUserId: string,
  idempotencyKey: string
): Promise<QuoteRequest | null> {
  const s = await load();
  return (
    Object.values(s.quotes).find(
      (q) => q.visitorUserId === visitorUserId && q.idempotencyKey === idempotencyKey
    ) ?? null
  );
}

export async function createQuoteRequest(input: CreateQuoteInput): Promise<QuoteRequest> {
  const s = await load();
  const now = new Date().toISOString();
  // Unique reference — retry a handful of times.
  let reference = quoteReference();
  let tries = 0;
  while (Object.values(s.quotes).some((q) => q.reference === reference) && tries < 10) {
    reference = quoteReference();
    tries++;
  }
  const q: QuoteRequest = {
    id: rid(),
    reference,
    ownerUserId: input.ownerUserId,
    visitorUserId: input.visitorUserId,
    conversationId: input.conversationId,
    messageId: input.messageId,
    status: 'submitted',
    customer: input.customer,
    customerMessage: input.customerMessage,
    items: input.items,
    subtotalMinor: input.subtotalMinor,
    currency: input.currency,
    idempotencyKey: input.idempotencyKey,
    createdAt: now,
  };
  s.quotes[q.id] = q;
  void persistSoon();
  return q;
}

export async function getQuoteRequest(id: string): Promise<QuoteRequest | null> {
  const s = await load();
  return s.quotes[id] ?? null;
}

export async function getQuoteRequestByReference(reference: string): Promise<QuoteRequest | null> {
  const s = await load();
  return Object.values(s.quotes).find((q) => q.reference === reference) ?? null;
}

export async function setQuoteRequestStatus(
  id: string,
  status: QuoteRequestStatus
): Promise<QuoteRequest | null> {
  const s = await load();
  const q = s.quotes[id];
  if (!q) return null;
  q.status = status;
  void persistSoon();
  return q;
}
