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
  Conversation,
  Message,
  NexUser,
  Product,
  Session,
  ShopSubscription,
} from '../types';
import { claimedPublicId, guestPublicId, internalId, rid } from '../ids';

interface Store {
  users: Record<string, NexUser>;
  sessions: Record<string, Session>;
  conversations: Record<string, Conversation>;
  messages: Record<string, Message>;
  products: Record<string, Product>;
  subscriptions: Record<string, ShopSubscription>; // keyed by userId
}

const DATA_FILE = path.join(process.cwd(), 'data', 'store.json');

// Module-level singleton. Shared across the Next.js dev server process.
let store: Store | null = null;
let loadPromise: Promise<Store> | null = null;

function emptyStore(): Store {
  return {
    users: {},
    sessions: {},
    conversations: {},
    messages: {},
    products: {},
    subscriptions: {},
  };
}

async function load(): Promise<Store> {
  if (store) return store;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const raw = await fs.readFile(DATA_FILE, 'utf8');
      store = JSON.parse(raw) as Store;
    } catch {
      store = emptyStore();
      await seed(store);
    }
    return store;
  })();
  return loadPromise;
}

let writeTimer: NodeJS.Timeout | null = null;
async function persistSoon(): Promise<void> {
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = setTimeout(async () => {
    if (!store) return;
    try {
      await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
      await fs.writeFile(DATA_FILE, JSON.stringify(store, null, 2), 'utf8');
    } catch {
      // Best-effort — dev persistence only.
    }
  }, 50);
}

// ---------------------------------------------------------------------------
// Seed: two demo claimed users so share-link journeys work out of the box.
// ---------------------------------------------------------------------------
async function seed(s: Store): Promise<void> {
  const now = new Date().toISOString();
  const alex: NexUser = {
    id: internalId(),
    nexId: 'NX-100001',
    slug: 'alex',
    state: 'business',
    displayName: 'Alex Rivera',
    country: 'GB',
    currencyPref: 'GBP',
    profileImage: null,
    about: 'Furniture maker in Bristol. Message me to commission a piece.',
    location: { city: 'Bristol', region: 'England', enabled: true },
    hideOnline: false,
    createdAt: now,
    lastSeenAt: now,
  };
  const maya: NexUser = {
    id: internalId(),
    nexId: 'NX-100002',
    slug: 'maya',
    state: 'business',
    displayName: 'Maya Putri',
    country: 'ID',
    currencyPref: 'IDR',
    profileImage: null,
    about: 'Batik studio, Yogyakarta. Custom orders welcome.',
    location: { city: 'Yogyakarta', region: 'Java', enabled: true },
    hideOnline: false,
    createdAt: now,
    lastSeenAt: now,
  };
  s.users[alex.id] = alex;
  s.users[maya.id] = maya;

  s.subscriptions[alex.id] = {
    userId: alex.id,
    planId: 'free',
    market: null,
    status: 'none',
    billingActive: false,
  };
  s.subscriptions[maya.id] = {
    userId: maya.id,
    planId: 'free',
    market: null,
    status: 'none',
    billingActive: false,
  };

  // Seed a few demo products for Alex so the shop renders.
  const products: Array<Omit<Product, 'id' | 'createdAt' | 'updatedAt'>> = [
    { shopUserId: alex.id, name: 'Oak side table', description: 'Hand-finished oak, 45cm.', priceMinor: 18900, currency: 'GBP', images: [], published: true },
    { shopUserId: alex.id, name: 'Walnut shelf', description: 'Floating walnut shelf, 80cm.', priceMinor: 12500, currency: 'GBP', images: [], published: true },
  ];
  for (const p of products) {
    const id = rid();
    s.products[id] = { ...p, id, createdAt: now, updatedAt: now };
  }
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------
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
    profileImage: null,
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

export async function claimGuest(
  guestId: string,
  input: { displayName: string; slug: string; country?: string | null; about?: string | null }
): Promise<NexUser | null> {
  const s = await load();
  const u = s.users[guestId];
  if (!u || u.state !== 'guest') return null;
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
  };
  s.users[guestId] = next;
  void persistSoon();
  return next;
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

export async function getSubscription(userId: string): Promise<ShopSubscription | null> {
  const s = await load();
  return s.subscriptions[userId] ?? null;
}

export async function setSubscription(sub: ShopSubscription): Promise<ShopSubscription> {
  const s = await load();
  s.subscriptions[sub.userId] = sub;
  void persistSoon();
  return sub;
}
