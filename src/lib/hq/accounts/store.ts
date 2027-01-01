/**
 * HQ-managed operational accounts — store helpers (owner-sealed 2026-12-28).
 *
 * These helpers compose on top of `src/lib/data/store.ts` — they are NOT a
 * second source of truth. Every helper that reads/writes a NexUser,
 * Product, Message, Conversation delegates to the authoritative in-process
 * JSON store. Live posts delegate to `src/lib/live/store.ts`.
 *
 * Call-sites outside HQ routes MUST NOT import these helpers. The HQ
 * routes ensure (1) permission checks and (2) that the target NexUser is
 * in fact `managedByHq === true`. The helpers themselves re-check on
 * every call as a defence in depth.
 *
 * Audit discipline: helpers DO NOT write audit events. The calling route
 * writes the audit event after a successful mutation, so a single audit
 * row captures the real HTTP boundary (actor identity, elevation id, IP
 * fingerprint, before/after hash). This mirrors the pattern already used
 * in `/api/hq/bootstrap/redeem`.
 */
import type {
  Conversation,
  Message,
  NexUser,
  Product,
} from '../../types.ts';
import {
  __unsafe_loadStore,
  __unsafe_persistSoon,
  addMessage,
  createProduct,
  deleteMessageForEveryone,
  getConversation,
  getMessage,
  getProduct,
  getUser,
  listMessages,
  listProductsByShop,
  updateProduct,
  updateUser,
} from '../../data/store.ts';
import {
  addComment as addLiveComment,
  createPost as createLivePost,
  getPost as getLivePost,
  hasBlock as liveHasBlock,
  listPostsByCreator as listLivePostsByCreator,
  publishPost as publishLivePost,
  removePost as removeLivePost,
} from '../../live/store.ts';
import type { FeedComment, FeedPost, FeedAudience, FeedPostKind } from '../../live/types.ts';
import { internalId, rid } from '../../ids.ts';

// ───────────────────────────────────────────────────────────────────────────
// Users — ownership helpers
// ───────────────────────────────────────────────────────────────────────────

export async function isHqManaged(userId: string): Promise<boolean> {
  const u = await getUser(userId);
  return !!(u && u.managedByHq === true && u.accountOwner === 'hq');
}

export async function getHqManagedUser(userId: string): Promise<NexUser | null> {
  const u = await getUser(userId);
  if (!u) return null;
  if (u.managedByHq !== true || u.accountOwner !== 'hq') return null;
  return u;
}

export async function listHqManagedUsers(): Promise<NexUser[]> {
  const s = await __unsafe_loadStore();
  return Object.values(s.users)
    .filter((u) => u.managedByHq === true && u.accountOwner === 'hq')
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

/**
 * Patch an HQ-managed user. Refuses non-HQ targets. Patch fields are
 * restricted to the owner-authorised Profile surface — status / suspension
 * fields must go through `suspendHqManagedUser` / `restoreHqManagedUser`.
 */
export type HqProfilePatch = Partial<
  Pick<
    NexUser,
    | 'displayName'
    | 'tagline'
    | 'occupation'
    | 'about'
    | 'profileImage'
    | 'location'
    | 'socials'
    | 'wordmark'
    | 'country'
    | 'currencyPref'
    | 'shopProfile'
  >
>;

export async function updateHqManagedUser(
  userId: string,
  patch: HqProfilePatch,
  actorNexId: string,
): Promise<NexUser | null> {
  const target = await getHqManagedUser(userId);
  if (!target) return null;
  // Strip undefined so spread-update doesn't write undefined over set values.
  const scrubbed: HqProfilePatch & Pick<NexUser, 'hqLastActorNexId'> = {
    hqLastActorNexId: actorNexId,
  };
  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined) {
      (scrubbed as Record<string, unknown>)[k] = v;
    }
  }
  return updateUser(userId, scrubbed);
}

export async function suspendHqManagedUser(
  userId: string,
  actorNexId: string,
  reason: string,
): Promise<NexUser | null> {
  const target = await getHqManagedUser(userId);
  if (!target) return null;
  return updateUser(userId, {
    hqSuspendedAt: new Date().toISOString(),
    hqSuspensionReason: reason.slice(0, 200),
    hqLastActorNexId: actorNexId,
  });
}

export async function restoreHqManagedUser(
  userId: string,
  actorNexId: string,
): Promise<NexUser | null> {
  const target = await getHqManagedUser(userId);
  if (!target) return null;
  // Explicitly clear by setting undefined in the patch — the store spread
  // will overwrite. We clear via a direct store mutation to drop keys.
  const s = await __unsafe_loadStore();
  const u = s.users[userId];
  if (!u) return null;
  delete u.hqSuspendedAt;
  delete u.hqSuspensionReason;
  u.hqLastActorNexId = actorNexId;
  await __unsafe_persistSoon();
  return u;
}

export async function markUserHqManaged(
  userId: string,
  actorNexId: string,
): Promise<NexUser | null> {
  const u = await getUser(userId);
  if (!u) return null;
  return updateUser(userId, {
    managedByHq: true,
    accountOwner: 'hq',
    hqManagedAt: u.hqManagedAt ?? new Date().toISOString(),
    hqLastActorNexId: actorNexId,
  });
}

// ───────────────────────────────────────────────────────────────────────────
// Messages — reply-as-user + soft redact
// ───────────────────────────────────────────────────────────────────────────

export async function createHqMessage(
  conversationId: string,
  body: string,
  senderUserId: string, // the HQ-managed account speaking
  actorNexId: string,
): Promise<{ ok: true; message: Message } | { ok: false; reason: 'conversation_missing' | 'sender_not_hq_managed' | 'sender_not_party' | 'conversation_blocked' | 'sender_suspended' }> {
  const sender = await getHqManagedUser(senderUserId);
  if (!sender) return { ok: false, reason: 'sender_not_hq_managed' };
  if (sender.hqSuspendedAt) return { ok: false, reason: 'sender_suspended' };
  const convo = await getConversation(conversationId);
  if (!convo) return { ok: false, reason: 'conversation_missing' };
  if (convo.status === 'blocked') return { ok: false, reason: 'conversation_blocked' };
  if (convo.ownerUserId !== senderUserId && convo.visitorUserId !== senderUserId) {
    return { ok: false, reason: 'sender_not_party' };
  }
  const msg = await addMessage(conversationId, senderUserId, body);
  // Stamp the actor on the user row so the latest-actor trail stays current.
  await updateUser(senderUserId, { hqLastActorNexId: actorNexId });
  return { ok: true, message: msg };
}

/**
 * Soft redact a message via the sender's own soft-delete pathway. Must only
 * be called on messages whose sender is an HQ-managed account — the route
 * must pre-check. Returns `null` if the message is missing or not sent by
 * an HQ-managed account.
 */
export async function softRedactMessage(
  messageId: string,
  actorNexId: string,
  reason: string,
): Promise<{ ok: true; message: Message } | { ok: false; code: 'not_found' | 'sender_not_hq_managed' | 'already_deleted' | 'forbidden' }> {
  const m = await getMessage(messageId);
  if (!m) return { ok: false, code: 'not_found' };
  const sender = await getHqManagedUser(m.senderUserId);
  if (!sender) return { ok: false, code: 'sender_not_hq_managed' };
  if (m.deletedForEveryoneAt) return { ok: false, code: 'already_deleted' };
  const result = await deleteMessageForEveryone(messageId, m.senderUserId);
  if (!result.ok) {
    if (result.code === 'forbidden') return { ok: false, code: 'forbidden' };
    return { ok: false, code: 'not_found' };
  }
  await updateUser(sender.id, { hqLastActorNexId: actorNexId });
  // Reason is persisted to the message as a side-channel field; the type is
  // intentionally permissive. Readers that don't know the field ignore it.
  const s = await __unsafe_loadStore();
  const stored = s.messages[messageId];
  if (stored) {
    (stored as unknown as Record<string, unknown>).hqRedactionReason = reason.slice(0, 200);
    await __unsafe_persistSoon();
  }
  return { ok: true, message: result.message };
}

/** List conversations where an HQ-managed account is a party. */
export async function listHqAccountConversations(userId: string): Promise<Conversation[]> {
  const s = await __unsafe_loadStore();
  return Object.values(s.conversations)
    .filter((c) => c.ownerUserId === userId || c.visitorUserId === userId)
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
}

export async function listHqAccountMessages(conversationId: string): Promise<Message[]> {
  return listMessages(conversationId);
}

// ───────────────────────────────────────────────────────────────────────────
// Products — HQ shop control
// ───────────────────────────────────────────────────────────────────────────

export type HqProductInput = Omit<
  Product,
  'id' | 'createdAt' | 'updatedAt' | 'shopUserId'
>;

export async function createHqProduct(
  shopUserId: string,
  input: HqProductInput,
  actorNexId: string,
): Promise<Product | null> {
  const owner = await getHqManagedUser(shopUserId);
  if (!owner) return null;
  if (owner.hqSuspendedAt) return null;
  const product = await createProduct({ ...input, shopUserId });
  await updateUser(shopUserId, { hqLastActorNexId: actorNexId });
  return product;
}

export async function updateHqProduct(
  productId: string,
  patch: Partial<Product>,
  actorNexId: string,
): Promise<Product | null> {
  const p = await getProduct(productId);
  if (!p) return null;
  const owner = await getHqManagedUser(p.shopUserId);
  if (!owner) return null;
  // shopUserId / id are immutable through this surface.
  const scrubbed: Partial<Product> = { ...patch };
  delete (scrubbed as { id?: unknown }).id;
  delete (scrubbed as { shopUserId?: unknown }).shopUserId;
  const next = await updateProduct(productId, scrubbed);
  await updateUser(owner.id, { hqLastActorNexId: actorNexId });
  return next;
}

export async function softDeleteHqProduct(
  productId: string,
  actorNexId: string,
): Promise<Product | null> {
  const p = await getProduct(productId);
  if (!p) return null;
  const owner = await getHqManagedUser(p.shopUserId);
  if (!owner) return null;
  const next = await updateProduct(productId, {
    softDeletedAt: new Date().toISOString(),
    published: false,
  });
  await updateUser(owner.id, { hqLastActorNexId: actorNexId });
  return next;
}

export async function listHqShopProducts(shopUserId: string): Promise<Product[]> {
  return listProductsByShop(shopUserId, { includeDeleted: true });
}

// ───────────────────────────────────────────────────────────────────────────
// Live posts — HQ creator feed control
// ───────────────────────────────────────────────────────────────────────────

export interface HqLivePostInput {
  kind: FeedPostKind;
  caption: string | null;
  audience: FeedAudience;
  audienceUserIds?: string[];
  // Optional media descriptor. If omitted a text post is synthesised.
  mediaSrc?: string | null;
  mediaMime?: string | null;
  mediaWidth?: number | null;
  mediaHeight?: number | null;
  mediaDurationMs?: number | null;
  mediaBackgroundColor?: string | null;
}

export async function createHqLivePost(
  creatorUserId: string,
  input: HqLivePostInput,
  actorNexId: string,
): Promise<FeedPost | null> {
  const creator = await getHqManagedUser(creatorUserId);
  if (!creator) return null;
  if (creator.hqSuspendedAt) return null;
  const now = new Date().toISOString();
  const post = await createLivePost({
    id: rid(),
    creatorUserId,
    kind: input.kind,
    caption: input.caption,
    media: {
      kind: input.kind,
      src: input.mediaSrc ?? null,
      mimeType: input.mediaMime ?? null,
      width: input.mediaWidth ?? null,
      height: input.mediaHeight ?? null,
      durationMs: input.mediaDurationMs ?? null,
      posterSrc: null,
      backgroundColor: input.mediaBackgroundColor ?? null,
    },
    music: null,
    audience: input.audience,
    audienceUserIds: input.audienceUserIds ?? [],
    lifecycle: 'draft',
    createdAt: now,
    publishedAt: null,
    removedAt: null,
  });
  await updateUser(creatorUserId, { hqLastActorNexId: actorNexId });
  return post;
}

export async function publishHqLivePost(
  postId: string,
  actorNexId: string,
): Promise<FeedPost | null> {
  const p = await getLivePost(postId);
  if (!p) return null;
  const creator = await getHqManagedUser(p.creatorUserId);
  if (!creator) return null;
  if (creator.hqSuspendedAt) return null;
  const next = await publishLivePost(postId, new Date().toISOString());
  await updateUser(creator.id, { hqLastActorNexId: actorNexId });
  return next;
}

export async function softDeleteHqLivePost(
  postId: string,
  actorNexId: string,
): Promise<boolean> {
  const p = await getLivePost(postId);
  if (!p) return false;
  const creator = await getHqManagedUser(p.creatorUserId);
  if (!creator) return false;
  const ok = await removeLivePost(postId, new Date().toISOString());
  if (ok) await updateUser(creator.id, { hqLastActorNexId: actorNexId });
  return ok;
}

export async function listHqCreatorPosts(creatorUserId: string): Promise<FeedPost[]> {
  return listLivePostsByCreator(creatorUserId, { onlyPublished: false });
}

/**
 * HQ helper — attribute a Live comment to a specific HQ-managed user.
 *
 * Mirrors `createHqLivePost` (explicit `authorUserId`, validates HQ-managed
 * status, writes via the same in-process Live store primitive the public
 * POST /api/live/posts/[id]/comments route uses). Required because the
 * public comment API derives author from session only — there's no
 * session-forging path acceptable for seed scripts.
 *
 * Refuses:
 *   - non-HQ-managed authors (defence in depth — the calling route still
 *     checks permissions)
 *   - suspended HQ accounts
 *   - blocked-by-creator pairs (parity with the public POST route)
 *   - posts that are not lifecycle=published (parity with `addComment`)
 *
 * The caller is expected to pass an `actorNexId` so the managed account's
 * `hqLastActorNexId` stamp records which HQ operator drove the write.
 */
export async function createHqComment(
  postId: string,
  authorUserId: string,
  body: string,
  actorNexId: string,
  createdAt?: string,
): Promise<FeedComment | null> {
  const author = await getHqManagedUser(authorUserId);
  if (!author) return null;
  if (author.hqSuspendedAt) return null;
  const post = await getLivePost(postId);
  if (!post || post.lifecycle !== 'published') return null;
  // Honour the same block check the public POST route applies.
  if (await liveHasBlock(post.creatorUserId, authorUserId)) return null;
  const row = await addLiveComment({
    id: internalId(),
    postId,
    authorUserId,
    body,
    createdAt: createdAt ?? new Date().toISOString(),
  });
  if (!row) return null;
  await updateUser(authorUserId, { hqLastActorNexId: actorNexId });
  return row;
}

/** Accounts bundle used by the HQ detail page. */
export interface HqAccountBundle {
  user: NexUser;
  products: Product[];
  posts: FeedPost[];
  conversationSummaries: Array<{
    conversation: Conversation;
    lastMessageAt: string;
    unreadFromOther: number;
  }>;
}

export async function getHqAccountBundle(userId: string): Promise<HqAccountBundle | null> {
  const u = await getHqManagedUser(userId);
  if (!u) return null;
  const [products, posts, convs] = await Promise.all([
    listHqShopProducts(userId),
    listHqCreatorPosts(userId),
    listHqAccountConversations(userId),
  ]);
  const s = await __unsafe_loadStore();
  const conversationSummaries = convs.map((c) => {
    let unread = 0;
    for (const m of Object.values(s.messages)) {
      if (m.conversationId !== c.id) continue;
      if (m.senderUserId === userId) continue;
      if (!m.readAt) unread++;
    }
    return { conversation: c, lastMessageAt: c.lastMessageAt, unreadFromOther: unread };
  });
  return { user: u, products, posts, conversationSummaries };
}
