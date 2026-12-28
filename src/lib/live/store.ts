/**
 * NEX Live — isolated persistence module.
 *
 * Deliberately kept OUT of src/lib/data/store.ts to keep the Live
 * feature a self-contained module. This mirrors the Link Page pattern
 * (src/lib/link-page/store.ts) for the same reasons:
 *   - Reduce blast radius on the central store.
 *   - Independent swap to Supabase when 0013_live_feed.sql is applied.
 *
 * Invariants enforced here:
 *   - One like per (postId, userId). Toggling off deletes the row.
 *   - One view row per (postId, viewerUserId). Repeat views bump lastAt.
 *   - A pending Connect request is unique per (sender, recipient).
 *   - A Connect request CANNOT be accepted after expiresAt.
 *   - Expiry is enforced lazily: every read of pending requests sweeps
 *     anything past expiresAt into 'expired' first.
 *   - Soft-deleted comments stay in the collection with deletedAt set.
 *   - Counters on FeedPost are maintained on every like/comment/view/
 *     share mutation — the convenience fields must stay in lock-step
 *     with the authoritative reaction/comment/view rows.
 *
 * Contact-control invariant (owner-sealed Principle #2):
 *   NONE of the mutations here (addLike, addComment, recordView,
 *   addFollow, createConnectRequest) touch the main store's contact
 *   graph. Acceptance of a Connect request is the ONLY code path that
 *   creates a contact, and it does so by calling the main store's
 *   contact-invitation accept flow — not by writing a contact directly.
 */
// NOTE: This module uses `node:` imports and MUST NOT be imported from
// Client Components. Pure helpers that client code needs (e.g. the
// Connect-request TTL + remaining-time label) live in `./connect-expiry.ts`,
// which is intentionally free of `node:` imports. If you need a value
// from here on the client, re-home it to `connect-expiry.ts` instead.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { CONNECT_TTL_MS } from './connect-expiry.ts';
import type {
  ConnectRequest,
  ConnectRequestStatus,
  FeedBlock,
  FeedComment,
  FeedPost,
  FeedReaction,
  FeedReport,
  FeedReportReason,
  FeedSave,
  FeedTip,
  FeedView,
  NotInterested,
  TipStatus,
} from './types.ts';

interface LiveStore {
  posts: Record<string, FeedPost>;
  /** Keyed `${postId}:${userId}`. */
  reactions: Record<string, FeedReaction>;
  comments: Record<string, FeedComment>;
  /** Keyed `${postId}:${viewerUserId}`. */
  views: Record<string, FeedView>;
  connectRequests: Record<string, ConnectRequest>;
  reports: Record<string, FeedReport>;
  /** Keyed `${blockerUserId}:${blockedUserId}`. */
  blocks: Record<string, FeedBlock>;
  notInterested: Record<string, NotInterested>;
  /** Keyed `${userId}:${postId}`. */
  saves: Record<string, FeedSave>;
  tips: Record<string, FeedTip>;
  /** Simple follower graph for the Subscribing tab. Keyed
   *  `${followerUserId}:${creatorUserId}`. Follow ≠ contact (Principle #2). */
  follows: Record<string, { followerUserId: string; creatorUserId: string; createdAt: string }>;
}

const DATA_FILE = path.join(process.cwd(), 'data', 'live.json');

export const LIVE_CONNECT_TTL_MS = CONNECT_TTL_MS;

// Hoist mutable state onto globalThis so Next.js dev-mode HMR reloads
// of this module do not reset the in-memory store between a mutation
// and its debounced persist. Under production / node --test the globals
// start empty and behave like plain module-scope `let`s.
declare global {
  // eslint-disable-next-line no-var
  var __nex_live_store_state__:
    | {
        mem: LiveStore | null;
        loadPromise: Promise<LiveStore> | null;
        persistTimer: NodeJS.Timeout | null;
        dirty: boolean;
        persistChain: Promise<void>;
      }
    | undefined;
}
const __state = (globalThis.__nex_live_store_state__ ??= {
  mem: null,
  loadPromise: null,
  persistTimer: null,
  dirty: false,
  persistChain: Promise.resolve(),
});

function emptyStore(): LiveStore {
  return {
    posts: {},
    reactions: {},
    comments: {},
    views: {},
    connectRequests: {},
    reports: {},
    blocks: {},
    notInterested: {},
    saves: {},
    tips: {},
    follows: {},
  };
}

async function load(): Promise<LiveStore> {
  if (__state.mem) return __state.mem;
  if (__state.loadPromise) return __state.loadPromise;
  __state.loadPromise = (async () => {
    try {
      const raw = await fs.readFile(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LiveStore>;
      __state.mem = {
        posts: parsed.posts ?? {},
        reactions: parsed.reactions ?? {},
        comments: parsed.comments ?? {},
        views: parsed.views ?? {},
        connectRequests: parsed.connectRequests ?? {},
        reports: parsed.reports ?? {},
        blocks: parsed.blocks ?? {},
        notInterested: parsed.notInterested ?? {},
        saves: parsed.saves ?? {},
        tips: parsed.tips ?? {},
        follows: parsed.follows ?? {},
      };
    } catch {
      __state.mem = emptyStore();
    }
    return __state.mem;
  })();
  return __state.loadPromise;
}

function persistSoon(): void {
  __state.dirty = true;
  if (__state.persistTimer) return;
  __state.persistTimer = setTimeout(() => {
    __state.persistTimer = null;
    void persistNow();
  }, 50);
}

/**
 * Serialise in-flight writes so two overlapping persistNow() calls
 * cannot interleave their temp-file races. (persistChain lives on
 * __state so it survives HMR reloads of this module.)
 */

async function persistNow(): Promise<void> {
  if (!__state.mem) return;
  __state.persistChain = __state.persistChain.then(() => persistNowInner()).catch(() => {});
  await __state.persistChain;
}

async function persistNowInner(): Promise<void> {
  if (!__state.mem) return;
  if (!__state.dirty) return;
  try {
    await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
    // Atomic write: write to a sibling .tmp-<pid> and rename over the
    // target. Rename within one directory is atomic on every FS we
    // support, so a reader is guaranteed to see either the previous
    // valid file or the new complete file — never a half-written one.
    const payload = JSON.stringify(__state.mem, null, 2);
    const tmp = `${DATA_FILE}.tmp-${process.pid}`;
    await fs.writeFile(tmp, payload, 'utf8');
    // Windows occasionally throws EPERM on rename when a reader has
    // the destination open for an instant (antivirus, another Node
    // process). Retry a few times with short backoff; if still
    // failing, best-effort copy + unlink so we don't leak a .tmp.
    let attempt = 0;
    const maxAttempts = 5;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      try {
        await fs.rename(tmp, DATA_FILE);
        break;
      } catch (e) {
        const err = e as NodeJS.ErrnoException;
        if ((err.code === 'EPERM' || err.code === 'EBUSY') && attempt < maxAttempts) {
          attempt += 1;
          await new Promise((res) => setTimeout(res, 25 * attempt));
          continue;
        }
        // Last-ditch copy-then-unlink. This is non-atomic but keeps
        // the ratchet moving so a user doesn't permanently lose the
        // most recent writes to a rename contention they can't fix.
        try {
          await fs.copyFile(tmp, DATA_FILE);
          await fs.unlink(tmp).catch(() => {});
        } catch {
          // Give up quietly; the next persist will try again.
          await fs.unlink(tmp).catch(() => {});
        }
        break;
      }
    }
    __state.dirty = false;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[live/store] persist failed:', err);
  }
}

/**
 * Flush any pending debounced write synchronously-ish. Safe to call
 * multiple times; safe to call before process exit. Returns a promise
 * that resolves once the on-disk file is consistent with the current
 * in-memory state.
 */
export async function __flushNow(): Promise<void> {
  if (__state.persistTimer) {
    clearTimeout(__state.persistTimer);
    __state.persistTimer = null;
  }
  await persistNow();
}

// Shutdown hooks. Install exactly once per process so repeated module
// reloads during dev don't pile listeners up. Each signal flushes and
// then re-emits default behaviour so the process actually exits.
declare global {
  // eslint-disable-next-line no-var
  var __nex_live_store_shutdown_installed__: boolean | undefined;
}
// Suppress the hook under `node --test`. The runner forks a child per
// test file and those children already exit cleanly; a global beforeExit
// flush there races on the real data file across many PIDs. We keep
// the hook active under the dev server / production node where there
// is a single long-lived process to protect.
const isTestRunner =
  !!process.env.NODE_TEST_CONTEXT ||
  process.argv.some((a) => a === '--test') ||
  process.env.NEX_SKIP_LIVE_SHUTDOWN_HOOK === '1';

if (!isTestRunner && !globalThis.__nex_live_store_shutdown_installed__) {
  globalThis.__nex_live_store_shutdown_installed__ = true;
  const bye = (signal: NodeJS.Signals) => {
    void (async () => {
      try {
        await __flushNow();
      } finally {
        // Re-raise with default handler by removing our listener and
        // re-sending the signal. On Windows SIGINT is translated by
        // Node into a normal exit, so if we can't re-raise we exit.
        process.removeListener(signal, bye as never);
        try {
          process.kill(process.pid, signal);
        } catch {
          process.exit(0);
        }
      }
    })();
  };
  process.on('SIGINT', bye);
  process.on('SIGTERM', bye);
  // beforeExit fires when the loop would otherwise exit cleanly; a
  // final sync flush protects the "ran a script, let it finish" case.
  process.on('beforeExit', () => {
    void __flushNow();
  });
}

/** Test-only reset. Does not touch disk. */
export function __resetInMemoryForTests(): void {
  __state.mem = emptyStore();
  __state.loadPromise = null;
  __state.dirty = false;
}

/** Public ensure-loaded hook for request handlers. */
export async function ensureLoaded(): Promise<void> {
  await load();
}

// ─── Post lifecycle ───────────────────────────────────────────────────────

export async function createPost(
  input: Omit<FeedPost, 'likeCount' | 'commentCount' | 'viewCount' | 'shareCount'>,
): Promise<FeedPost> {
  const s = await load();
  const post: FeedPost = {
    ...input,
    likeCount: 0,
    commentCount: 0,
    viewCount: 0,
    shareCount: 0,
  };
  s.posts[post.id] = post;
  persistSoon();
  return post;
}

export async function getPost(postId: string): Promise<FeedPost | null> {
  const s = await load();
  return s.posts[postId] ?? null;
}

export async function listPostsByCreator(
  creatorUserId: string,
  opts: { onlyPublished?: boolean } = {},
): Promise<FeedPost[]> {
  const s = await load();
  const rows = Object.values(s.posts).filter((p) => {
    if (p.creatorUserId !== creatorUserId) return false;
    if (p.lifecycle === 'removed') return false;
    if (opts.onlyPublished && p.lifecycle !== 'published') return false;
    return true;
  });
  return rows.sort((a, b) => (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt));
}

/** Discovery feed — public lifecycle=published posts only, excluding any
 *  blocked-from-me creators. Ranking in this dev-tier implementation is
 *  recency-first; the API route may re-rank. */
export async function listPublicFeed(
  viewerUserId: string | null,
  opts: { limit?: number; before?: string } = {},
): Promise<FeedPost[]> {
  const s = await load();
  const blockedCreators = viewerUserId ? collectBlockedCreators(s, viewerUserId) : new Set<string>();
  const notInterestedPosts = viewerUserId
    ? new Set(
        Object.values(s.notInterested)
          .filter((n) => n.userId === viewerUserId && n.postId)
          .map((n) => n.postId as string),
      )
    : new Set<string>();
  const notInterestedCreators = viewerUserId
    ? new Set(
        Object.values(s.notInterested)
          .filter((n) => n.userId === viewerUserId && n.targetUserId)
          .map((n) => n.targetUserId as string),
      )
    : new Set<string>();
  const rows = Object.values(s.posts).filter((p) => {
    if (p.lifecycle !== 'published') return false;
    if (p.audience !== 'public') return false;
    if (blockedCreators.has(p.creatorUserId)) return false;
    if (notInterestedCreators.has(p.creatorUserId)) return false;
    if (notInterestedPosts.has(p.id)) return false;
    return true;
  });
  rows.sort((a, b) => (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt));
  const sliced = opts.before
    ? rows.filter((p) => (p.publishedAt ?? p.createdAt) < opts.before!)
    : rows;
  return opts.limit ? sliced.slice(0, opts.limit) : sliced;
}

/** Subscribing-tab feed — posts from creators the viewer follows. */
export async function listSubscribingFeed(
  viewerUserId: string,
  opts: { limit?: number; before?: string } = {},
): Promise<FeedPost[]> {
  const s = await load();
  const following = new Set(
    Object.values(s.follows)
      .filter((f) => f.followerUserId === viewerUserId)
      .map((f) => f.creatorUserId),
  );
  if (following.size === 0) return [];
  const blockedCreators = collectBlockedCreators(s, viewerUserId);
  const rows = Object.values(s.posts).filter((p) => {
    if (p.lifecycle !== 'published') return false;
    if (!following.has(p.creatorUserId)) return false;
    if (blockedCreators.has(p.creatorUserId)) return false;
    // Subscribing tab honours creator's audience setting.
    if (p.audience === 'private') return false;
    if (p.audience === 'selected' && !p.audienceUserIds.includes(viewerUserId)) return false;
    return true;
  });
  rows.sort((a, b) => (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt));
  const sliced = opts.before
    ? rows.filter((p) => (p.publishedAt ?? p.createdAt) < opts.before!)
    : rows;
  return opts.limit ? sliced.slice(0, opts.limit) : sliced;
}

export async function publishPost(postId: string, publishedAt: string): Promise<FeedPost | null> {
  const s = await load();
  const p = s.posts[postId];
  if (!p) return null;
  if (p.lifecycle === 'removed') return null;
  p.lifecycle = 'published';
  p.publishedAt = p.publishedAt ?? publishedAt;
  persistSoon();
  return p;
}

export async function updatePost(
  postId: string,
  patch: Partial<Pick<FeedPost, 'caption' | 'audience' | 'audienceUserIds'>>,
): Promise<FeedPost | null> {
  const s = await load();
  const p = s.posts[postId];
  if (!p) return null;
  if (p.lifecycle === 'removed') return null;
  if (patch.caption !== undefined) p.caption = patch.caption;
  if (patch.audience !== undefined) p.audience = patch.audience;
  if (patch.audienceUserIds !== undefined) p.audienceUserIds = patch.audienceUserIds;
  persistSoon();
  return p;
}

export async function removePost(postId: string, removedAt: string): Promise<boolean> {
  const s = await load();
  const p = s.posts[postId];
  if (!p) return false;
  p.lifecycle = 'removed';
  p.removedAt = removedAt;
  persistSoon();
  return true;
}

export async function bumpShareCount(postId: string): Promise<void> {
  const s = await load();
  const p = s.posts[postId];
  if (!p || p.lifecycle === 'removed') return;
  p.shareCount += 1;
  persistSoon();
}

// ─── Reactions (likes) ────────────────────────────────────────────────────

function reactionKey(postId: string, userId: string): string {
  return `${postId}:${userId}`;
}

export async function toggleLike(
  postId: string,
  userId: string,
  now: string,
): Promise<{ liked: boolean; likeCount: number }> {
  const s = await load();
  const p = s.posts[postId];
  if (!p || p.lifecycle !== 'published') {
    return { liked: false, likeCount: p?.likeCount ?? 0 };
  }
  const key = reactionKey(postId, userId);
  const existing = s.reactions[key];
  if (existing) {
    delete s.reactions[key];
    p.likeCount = Math.max(0, p.likeCount - 1);
    persistSoon();
    return { liked: false, likeCount: p.likeCount };
  }
  s.reactions[key] = { postId, userId, kind: 'like', createdAt: now };
  p.likeCount += 1;
  persistSoon();
  return { liked: true, likeCount: p.likeCount };
}

export async function hasLiked(postId: string, userId: string): Promise<boolean> {
  const s = await load();
  return Boolean(s.reactions[reactionKey(postId, userId)]);
}

// ─── Comments ─────────────────────────────────────────────────────────────

export async function addComment(
  input: Omit<FeedComment, 'editedAt' | 'deletedAt' | 'deletedBy'>,
): Promise<FeedComment | null> {
  const s = await load();
  const p = s.posts[input.postId];
  if (!p || p.lifecycle !== 'published') return null;
  const row: FeedComment = { ...input, editedAt: null, deletedAt: null, deletedBy: null };
  s.comments[row.id] = row;
  p.commentCount += 1;
  persistSoon();
  return row;
}

export async function editComment(
  commentId: string,
  authorUserId: string,
  body: string,
  editedAt: string,
): Promise<FeedComment | null> {
  const s = await load();
  const c = s.comments[commentId];
  if (!c) return null;
  if (c.authorUserId !== authorUserId) return null;
  if (c.deletedAt) return null;
  c.body = body;
  c.editedAt = editedAt;
  persistSoon();
  return c;
}

/** Soft-delete. Author OR creator-of-post may delete; creator-delete is a
 *  moderation action. */
export async function softDeleteComment(
  commentId: string,
  byUserId: string,
  deletedAt: string,
): Promise<boolean> {
  const s = await load();
  const c = s.comments[commentId];
  if (!c) return false;
  if (c.deletedAt) return true;
  const post = s.posts[c.postId];
  const authorised = c.authorUserId === byUserId || post?.creatorUserId === byUserId;
  if (!authorised) return false;
  c.deletedAt = deletedAt;
  c.deletedBy = byUserId;
  if (post) post.commentCount = Math.max(0, post.commentCount - 1);
  persistSoon();
  return true;
}

export async function listCommentsFor(postId: string): Promise<FeedComment[]> {
  const s = await load();
  return Object.values(s.comments)
    .filter((c) => c.postId === postId && !c.deletedAt)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

// ─── Views ────────────────────────────────────────────────────────────────

function viewKey(postId: string, viewerUserId: string): string {
  return `${postId}:${viewerUserId}`;
}

export async function recordView(
  postId: string,
  viewerUserId: string,
  now: string,
): Promise<void> {
  const s = await load();
  const p = s.posts[postId];
  if (!p || p.lifecycle !== 'published') return;
  // Do not count the creator's own views.
  if (p.creatorUserId === viewerUserId) return;
  const key = viewKey(postId, viewerUserId);
  const existing = s.views[key];
  if (existing) {
    existing.lastAt = now;
  } else {
    s.views[key] = { postId, viewerUserId, firstAt: now, lastAt: now };
    p.viewCount += 1;
  }
  persistSoon();
}

/**
 * Read-only: all `FeedView` rows attributed to posts owned by the
 * given creator. Used by the Sponsor pitch dashboard's traffic graph
 * (Phase 1 — owner-sealed 2026-12-24) to compute the honest daily
 * unique viewers aggregate.
 *
 * Returns a shallow copy so the caller cannot mutate the in-memory
 * singleton. No lifecycle filter here — the aggregator restricts by
 * post-id set, and the caller decides which posts count.
 */
export async function listViewsForCreator(
  creatorUserId: string,
): Promise<readonly FeedView[]> {
  const s = await load();
  // Build the creator's post-id set first so we iterate views once.
  const creatorPostIds = new Set<string>();
  for (const post of Object.values(s.posts)) {
    if (post.creatorUserId === creatorUserId) creatorPostIds.add(post.id);
  }
  const rows: FeedView[] = [];
  for (const view of Object.values(s.views)) {
    if (creatorPostIds.has(view.postId)) {
      rows.push({ ...view });
    }
  }
  return rows;
}

// ─── Follows (separate from contacts — Principle #2) ─────────────────────

function followKey(followerUserId: string, creatorUserId: string): string {
  return `${followerUserId}:${creatorUserId}`;
}

export async function setFollow(
  followerUserId: string,
  creatorUserId: string,
  now: string,
  value: boolean,
): Promise<boolean> {
  if (followerUserId === creatorUserId) return false;
  const s = await load();
  const key = followKey(followerUserId, creatorUserId);
  if (value) {
    s.follows[key] = { followerUserId, creatorUserId, createdAt: now };
  } else {
    delete s.follows[key];
  }
  persistSoon();
  return value;
}

export async function isFollowing(
  followerUserId: string,
  creatorUserId: string,
): Promise<boolean> {
  const s = await load();
  return Boolean(s.follows[followKey(followerUserId, creatorUserId)]);
}

// ─── Connect requests (72-hour lifecycle) ────────────────────────────────

/** Sweep any pending request whose expiresAt is in the past into 'expired'.
 *  Called before every read of pending requests. Idempotent. */
async function sweepExpired(now: string): Promise<void> {
  const s = await load();
  let changed = false;
  for (const r of Object.values(s.connectRequests)) {
    if (r.status === 'pending' && r.expiresAt <= now) {
      r.status = 'expired';
      r.decidedAt = now;
      changed = true;
    }
  }
  if (changed) persistSoon();
}

export async function createConnectRequest(input: {
  id: string;
  senderUserId: string;
  recipientUserId: string;
  sourcePostId: string | null;
  message: string | null;
  now: string;
}): Promise<{ ok: true; request: ConnectRequest } | { ok: false; reason: 'self' | 'blocked' | 'duplicate_pending' }> {
  if (input.senderUserId === input.recipientUserId) return { ok: false, reason: 'self' };
  const s = await load();
  await sweepExpired(input.now);
  // Block check — recipient blocking sender or sender blocking recipient.
  if (
    s.blocks[`${input.recipientUserId}:${input.senderUserId}`] ||
    s.blocks[`${input.senderUserId}:${input.recipientUserId}`]
  ) {
    return { ok: false, reason: 'blocked' };
  }
  // Dedupe pending.
  for (const r of Object.values(s.connectRequests)) {
    if (
      r.status === 'pending' &&
      r.senderUserId === input.senderUserId &&
      r.recipientUserId === input.recipientUserId
    ) {
      return { ok: false, reason: 'duplicate_pending' };
    }
  }
  const expiresAtMs = Date.parse(input.now) + CONNECT_TTL_MS;
  const req: ConnectRequest = {
    id: input.id,
    senderUserId: input.senderUserId,
    recipientUserId: input.recipientUserId,
    sourcePostId: input.sourcePostId,
    message: input.message,
    status: 'pending',
    createdAt: input.now,
    decidedAt: null,
    expiresAt: new Date(expiresAtMs).toISOString(),
  };
  s.connectRequests[req.id] = req;
  persistSoon();
  return { ok: true, request: req };
}

export async function decideConnectRequest(input: {
  id: string;
  byUserId: string;
  action: 'accept' | 'decline' | 'withdraw' | 'block';
  now: string;
}): Promise<{ ok: true; request: ConnectRequest } | { ok: false; reason: 'not_found' | 'forbidden' | 'expired' | 'already_decided' }> {
  const s = await load();
  await sweepExpired(input.now);
  const r = s.connectRequests[input.id];
  if (!r) return { ok: false, reason: 'not_found' };
  if (r.status === 'expired') return { ok: false, reason: 'expired' };
  if (r.status !== 'pending') return { ok: false, reason: 'already_decided' };
  const isRecipient = r.recipientUserId === input.byUserId;
  const isSender = r.senderUserId === input.byUserId;
  if (input.action === 'withdraw') {
    if (!isSender) return { ok: false, reason: 'forbidden' };
    r.status = 'withdrawn';
  } else {
    if (!isRecipient) return { ok: false, reason: 'forbidden' };
    if (input.action === 'accept') r.status = 'accepted';
    else if (input.action === 'decline') r.status = 'declined';
    else if (input.action === 'block') r.status = 'blocked';
  }
  r.decidedAt = input.now;
  persistSoon();
  return { ok: true, request: r };
}

export async function getConnectRequest(id: string): Promise<ConnectRequest | null> {
  const s = await load();
  return s.connectRequests[id] ?? null;
}

export async function listConnectRequestsFor(
  userId: string,
  opts: { direction: 'incoming' | 'outgoing'; status?: ConnectRequestStatus; now: string },
): Promise<ConnectRequest[]> {
  const s = await load();
  await sweepExpired(opts.now);
  const rows = Object.values(s.connectRequests).filter((r) => {
    if (opts.direction === 'incoming' && r.recipientUserId !== userId) return false;
    if (opts.direction === 'outgoing' && r.senderUserId !== userId) return false;
    if (opts.status && r.status !== opts.status) return false;
    return true;
  });
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// ─── Reports ──────────────────────────────────────────────────────────────

export async function reportPost(input: {
  id: string;
  postId: string;
  reporterUserId: string;
  reason: FeedReportReason;
  context: string | null;
  now: string;
}): Promise<FeedReport | null> {
  const s = await load();
  const p = s.posts[input.postId];
  if (!p) return null;
  // Dedupe per reporter.
  for (const r of Object.values(s.reports)) {
    if (r.postId === input.postId && r.reporterUserId === input.reporterUserId) return r;
  }
  const row: FeedReport = {
    id: input.id,
    postId: input.postId,
    reporterUserId: input.reporterUserId,
    reason: input.reason,
    context: input.context,
    status: 'open',
    createdAt: input.now,
    resolvedAt: null,
    resolvedBy: null,
  };
  s.reports[row.id] = row;
  persistSoon();
  return row;
}

// ─── Blocks ───────────────────────────────────────────────────────────────

function blockKey(blocker: string, blocked: string): string {
  return `${blocker}:${blocked}`;
}

export async function setBlock(
  blockerUserId: string,
  blockedUserId: string,
  now: string,
  value: boolean,
): Promise<boolean> {
  if (blockerUserId === blockedUserId) return false;
  const s = await load();
  const key = blockKey(blockerUserId, blockedUserId);
  if (value) {
    s.blocks[key] = { blockerUserId, blockedUserId, createdAt: now };
  } else {
    delete s.blocks[key];
  }
  persistSoon();
  return value;
}

export async function hasBlock(blockerUserId: string, blockedUserId: string): Promise<boolean> {
  const s = await load();
  return Boolean(s.blocks[blockKey(blockerUserId, blockedUserId)]);
}

function collectBlockedCreators(s: LiveStore, viewerUserId: string): Set<string> {
  const out = new Set<string>();
  for (const b of Object.values(s.blocks)) {
    if (b.blockerUserId === viewerUserId) out.add(b.blockedUserId);
  }
  return out;
}

// ─── Not interested ──────────────────────────────────────────────────────

export async function markNotInterested(input: {
  id: string;
  userId: string;
  targetUserId: string | null;
  postId: string | null;
  now: string;
}): Promise<NotInterested | null> {
  if (!input.targetUserId && !input.postId) return null;
  const s = await load();
  const row: NotInterested = {
    id: input.id,
    userId: input.userId,
    targetUserId: input.targetUserId,
    postId: input.postId,
    createdAt: input.now,
  };
  s.notInterested[row.id] = row;
  persistSoon();
  return row;
}

// ─── Saves ────────────────────────────────────────────────────────────────

function saveKey(userId: string, postId: string): string {
  return `${userId}:${postId}`;
}

export async function setSave(
  userId: string,
  postId: string,
  now: string,
  value: boolean,
): Promise<boolean> {
  const s = await load();
  const key = saveKey(userId, postId);
  if (value) {
    s.saves[key] = { userId, postId, createdAt: now };
  } else {
    delete s.saves[key];
  }
  persistSoon();
  return value;
}

export async function hasSave(userId: string, postId: string): Promise<boolean> {
  const s = await load();
  return Boolean(s.saves[saveKey(userId, postId)]);
}

export async function listSavesFor(userId: string): Promise<FeedSave[]> {
  const s = await load();
  return Object.values(s.saves)
    .filter((r) => r.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// ─── Tips (Stripe Connect boundary) ──────────────────────────────────────
//
// WARNING: Rows here MUST only be inserted after a confirmed Stripe
// payment-intent + transfer. The API route refuses to call this until
// Stripe Connect is approved + wired. Never simulate a tip.

export async function insertTipRecord(input: {
  id: string;
  senderUserId: string;
  creatorUserId: string;
  postId: string | null;
  amountMinor: number;
  currency: string;
  stripePaymentIntent: string;
  stripeTransferId: string | null;
  status: TipStatus;
  now: string;
}): Promise<FeedTip> {
  const s = await load();
  const row: FeedTip = {
    id: input.id,
    senderUserId: input.senderUserId,
    creatorUserId: input.creatorUserId,
    postId: input.postId,
    amountMinor: input.amountMinor,
    currency: input.currency,
    stripePaymentIntent: input.stripePaymentIntent,
    stripeTransferId: input.stripeTransferId,
    status: input.status,
    createdAt: input.now,
    settledAt: input.status === 'succeeded' ? input.now : null,
  };
  s.tips[row.id] = row;
  persistSoon();
  return row;
}
