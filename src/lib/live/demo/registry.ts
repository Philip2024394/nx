/**
 * NEX Live — demonstration data registry.
 *
 * STATIC demo creators + posts + Connect requests used ONLY when
 * `NEX_LIVE_DEMO=1`. Nothing here is persisted to `data/store.json`.
 *
 * Isolation guarantees:
 *   - Every demo creator id starts with `demo_`.
 *   - Demo creators are NOT inserted into the real user store — they
 *     surface through fallback resolvers in `/api/live/feed`,
 *     `/[slug]/live` and `/api/live/connect` only.
 *   - Demo creators carry `__demo: true` on their resolved shape, which
 *     the UI can inspect to render a "demonstration" badge.
 *   - Demo posts seeded into `data/live.json` carry `id` values prefixed
 *     with `demo_` and `creatorUserId` pointing to a demo creator.
 *     Because the real user store doesn't know those creators, demo
 *     posts are silently skipped by the feed in production (when demo
 *     mode is off) — the `getUser` fallback returns null and the feed
 *     loop `continue`s.
 *
 * Attribution for video sources — Google's public gtv-videos-bucket
 * (Blender Open Movies, CC-BY 3.0). These URLs have been stable public
 * hosting for 10+ years and are the canonical demo videos across the
 * web. They are NOT NEX-hosted content; they are external references.
 * Owner approval can swap these for any other CC-licensed source by
 * editing this file.
 */
import type { FeedPost, FeedPostKind } from '../types.ts';

/** Shape returned by the demo creator resolver. Mirrors the subset of
 *  NexUser that `/api/live/feed` and `/[slug]/live` actually read. */
export interface DemoCreator {
  id: string;
  nexId: string;
  slug: string;
  state: 'claimed';
  displayName: string;
  profileImage: string | null;
  tagline: string | null;
  about: string | null;
  /** UI badge marker so demo identity is never confused for a real user. */
  __demo: true;
}

export const DEMO_CREATORS: Record<string, DemoCreator> = {
  demo_sarah: {
    id: 'demo_sarah',
    nexId: 'NX-DEMO-SARAH',
    slug: 'sarah-demo',
    state: 'claimed',
    displayName: 'Sarah (demo)',
    profileImage: '/avatar-presets/av1.webp',
    tagline: 'Demonstration creator · travel + lifestyle',
    about:
      'Demonstration profile used to show how NEX Live looks when a creator is active. Sarah is not a real NEX user.',
    __demo: true,
  },
  demo_alex: {
    id: 'demo_alex',
    nexId: 'NX-DEMO-ALEX',
    slug: 'alex-demo',
    state: 'claimed',
    displayName: 'Alex (demo)',
    profileImage: '/avatar-presets/av2.webp',
    tagline: 'Demonstration creator · maker videos',
    about:
      'Demonstration profile used to show how NEX Live looks for a video-first creator. Alex is not a real NEX user.',
    __demo: true,
  },
  demo_maya: {
    id: 'demo_maya',
    nexId: 'NX-DEMO-MAYA',
    slug: 'maya-demo',
    state: 'claimed',
    displayName: 'Maya (demo)',
    profileImage: '/avatar-presets/av3.webp',
    tagline: 'Demonstration creator · photography',
    about:
      'Demonstration profile used to show how a photography feed looks on NEX Live. Maya is not a real NEX user.',
    __demo: true,
  },
  demo_ravi: {
    id: 'demo_ravi',
    nexId: 'NX-DEMO-RAVI',
    slug: 'ravi-demo',
    state: 'claimed',
    displayName: 'Ravi (demo)',
    profileImage: '/avatar-presets/av4.webp',
    tagline: 'Demonstration creator · thoughts + writing',
    about:
      'Demonstration profile used to show how text-style posts look on NEX Live. Ravi is not a real NEX user.',
    __demo: true,
  },
};

export function getDemoCreator(id: string): DemoCreator | null {
  return DEMO_CREATORS[id] ?? null;
}

export function getDemoCreatorBySlug(slug: string): DemoCreator | null {
  for (const c of Object.values(DEMO_CREATORS)) {
    if (c.slug === slug) return c;
  }
  return null;
}

// ─── Demo posts ───────────────────────────────────────────────────────────

/** Fixed timestamps so demo recency is predictable and seeding is
 *  idempotent (seed uses `post.id` as key — rerunning never duplicates). */
const T_BASE = '2026-12-22T19:00:00.000Z';
const minutesAgo = (base: string, mins: number): string => {
  const d = new Date(base);
  d.setMinutes(d.getMinutes() - mins);
  return d.toISOString();
};

/** External CC-BY video (Blender Open Movies on Google's gtv-videos-bucket). */
const VIDEO_BBB = 'https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';
const VIDEO_ELEPHANTS = 'https://storage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4';
const VIDEO_SINTEL = 'https://storage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4';

function demoPost(
  idSuffix: string,
  creatorUserId: string,
  kind: FeedPostKind,
  publishedAtMinsAgo: number,
  caption: string | null,
  media: {
    src: string | null;
    mimeType: string | null;
    width: number | null;
    height: number | null;
    durationMs: number | null;
    posterSrc: string | null;
    backgroundColor: string | null;
  },
  counters: { likeCount: number; commentCount: number; viewCount: number; shareCount: number },
): FeedPost {
  const publishedAt = minutesAgo(T_BASE, publishedAtMinsAgo);
  return {
    id: `demo_post_${idSuffix}`,
    creatorUserId,
    kind,
    caption,
    media: { kind, ...media },
    music: null,
    audience: 'public',
    audienceUserIds: [],
    lifecycle: 'published',
    likeCount: counters.likeCount,
    commentCount: counters.commentCount,
    viewCount: counters.viewCount,
    shareCount: counters.shareCount,
    createdAt: publishedAt,
    publishedAt,
    removedAt: null,
  };
}

/** 8 demo posts across 4 demo creators. Ordered newest first (lowest
 *  minutesAgo). Keep one of each kind per creator where it makes sense
 *  so every feature is exercised. */
export const DEMO_POSTS: FeedPost[] = [
  // Sarah — video (vertical hero) + photo + text
  demoPost(
    'sarah_1',
    'demo_sarah',
    'video',
    2,
    'Morning in the mountains · demo post',
    {
      src: VIDEO_BBB,
      mimeType: 'video/mp4',
      width: 1920,
      height: 1080,
      durationMs: 60000,
      posterSrc: '/nex-wallpaper-phone.webp',
      backgroundColor: '#0f2a2e',
    },
    { likeCount: 1247, commentCount: 38, viewCount: 9821, shareCount: 56 },
  ),
  demoPost(
    'sarah_2',
    'demo_sarah',
    'image',
    18,
    'Morning light — just one of those perfect moments.',
    {
      src: '/nex-wallpaper.webp',
      mimeType: 'image/webp',
      width: 1080,
      height: 1920,
      durationMs: null,
      posterSrc: null,
      backgroundColor: '#1b2a1f',
    },
    { likeCount: 412, commentCount: 11, viewCount: 2340, shareCount: 8 },
  ),
  // Alex — video + video (maker/demo-first creator)
  demoPost(
    'alex_1',
    'demo_alex',
    'video',
    7,
    'Workshop build log #7. Making things with your hands is still the best way to learn.',
    {
      src: VIDEO_ELEPHANTS,
      mimeType: 'video/mp4',
      width: 1920,
      height: 1080,
      durationMs: 72000,
      posterSrc: '/landing-shop/jean-patches.webp',
      backgroundColor: '#1a1a1a',
    },
    { likeCount: 2103, commentCount: 72, viewCount: 15402, shareCount: 141 },
  ),
  demoPost(
    'alex_2',
    'demo_alex',
    'video',
    34,
    'Next project reveal · demo video',
    {
      src: VIDEO_SINTEL,
      mimeType: 'video/mp4',
      width: 1920,
      height: 1080,
      durationMs: 55000,
      posterSrc: '/landing-shop/baseball-cap.webp',
      backgroundColor: '#201510',
    },
    { likeCount: 876, commentCount: 24, viewCount: 6712, shareCount: 33 },
  ),
  // Maya — photography feed
  demoPost(
    'maya_1',
    'demo_maya',
    'image',
    12,
    'Sneaker still life. Window light, no flash. Demo post.',
    {
      src: '/landing-shop/gap-trainers.webp',
      mimeType: 'image/webp',
      width: 1200,
      height: 1500,
      durationMs: null,
      posterSrc: null,
      backgroundColor: '#8a7a6a',
    },
    { likeCount: 318, commentCount: 9, viewCount: 1420, shareCount: 5 },
  ),
  demoPost(
    'maya_2',
    'demo_maya',
    'image',
    45,
    'Tee studies — colour and fold.',
    {
      src: '/landing-shop/shirt-designer.webp',
      mimeType: 'image/webp',
      width: 1200,
      height: 1500,
      durationMs: null,
      posterSrc: null,
      backgroundColor: '#403a3a',
    },
    { likeCount: 221, commentCount: 4, viewCount: 980, shareCount: 2 },
  ),
  // Ravi — text posts (gradient backgrounds — no media needed)
  demoPost(
    'ravi_1',
    'demo_ravi',
    'text',
    28,
    'Small, slow, quiet work beats loud, fast, panicked work every single time. Share this if you needed to hear it today.',
    {
      src: null,
      mimeType: null,
      width: null,
      height: null,
      durationMs: null,
      posterSrc: null,
      backgroundColor: '#1a3a5a',
    },
    { likeCount: 1932, commentCount: 48, viewCount: 11240, shareCount: 203 },
  ),
  demoPost(
    'ravi_2',
    'demo_ravi',
    'text',
    65,
    'The phone is a tool. Pick it up, use it, put it down. The rest of your life is not inside it.',
    {
      src: null,
      mimeType: null,
      width: null,
      height: null,
      durationMs: null,
      posterSrc: null,
      backgroundColor: '#4a1a3a',
    },
    { likeCount: 764, commentCount: 19, viewCount: 4210, shareCount: 71 },
  ),
];

// ─── Demo Connect requests (synthetic incoming) ─────────────────────────

/** Demo Connect request keyed by (viewer, sender). State is kept in
 *  memory per-process — restart the dev server to reset. Nothing here
 *  persists to `data/live.json`. */
import type { ConnectRequest, ConnectRequestStatus } from '../types.ts';

interface DemoConnectState {
  status: ConnectRequestStatus;
  decidedAt: string | null;
}

/** Keyed `${viewerUserId}::${senderDemoId}`. */
const demoConnectStore = new Map<string, DemoConnectState>();

function demoConnectKey(viewerId: string, senderDemoId: string): string {
  return `${viewerId}::${senderDemoId}`;
}

/** Demo sender IDs that send incoming requests to the current viewer. */
export const DEMO_CONNECT_SENDERS: string[] = ['demo_sarah', 'demo_alex'];

/** Compute the synthetic incoming Connect requests for a given viewer.
 *  Status defaults to 'pending' unless the viewer has already acted on
 *  a specific sender in this process. */
export function getDemoIncomingRequestsFor(viewerId: string, now: string): ConnectRequest[] {
  // Spread createdAt times so the two cards look naturally ordered.
  const baseCreated = new Date(now).getTime();
  const result: ConnectRequest[] = [];
  for (let i = 0; i < DEMO_CONNECT_SENDERS.length; i += 1) {
    const senderId = DEMO_CONNECT_SENDERS[i]!;
    const createdAt = new Date(baseCreated - (i + 1) * 60 * 60 * 1000).toISOString(); // 1h, 2h ago
    const expiresAt = new Date(new Date(createdAt).getTime() + 72 * 60 * 60 * 1000).toISOString();
    const key = demoConnectKey(viewerId, senderId);
    const state = demoConnectStore.get(key) ?? { status: 'pending' as ConnectRequestStatus, decidedAt: null };
    result.push({
      id: `demo_cr_${senderId.replace('demo_', '')}_to_${viewerId}`,
      senderUserId: senderId,
      recipientUserId: viewerId,
      sourcePostId: null,
      message:
        senderId === 'demo_sarah'
          ? 'Hi — loved your profile! Would like to connect. (demonstration)'
          : 'Would love to swap notes on your work. (demonstration)',
      status: state.status,
      createdAt,
      decidedAt: state.decidedAt,
      expiresAt,
    });
  }
  return result;
}

/** Parse a demo Connect request id back into (senderId, viewerId). */
export function parseDemoConnectId(
  id: string,
): { senderDemoId: string; viewerId: string } | null {
  const m = /^demo_cr_(sarah|alex)_to_(.+)$/.exec(id);
  if (!m) return null;
  return { senderDemoId: `demo_${m[1]}`, viewerId: m[2]! };
}

/** Transition a demo Connect request in memory. Returns the new request
 *  state. Used by the Connect decide handler. */
export function decideDemoConnect(
  id: string,
  byUserId: string,
  action: 'accept' | 'decline' | 'withdraw' | 'block',
  now: string,
): { ok: true; request: ConnectRequest } | { ok: false; reason: string } {
  const parsed = parseDemoConnectId(id);
  if (!parsed) return { ok: false, reason: 'not_found' };
  if (parsed.viewerId !== byUserId) return { ok: false, reason: 'forbidden' };
  // Demo requests are incoming — only accept/decline/block are valid for
  // the recipient. 'withdraw' is a sender action and does not apply.
  if (action === 'withdraw') return { ok: false, reason: 'forbidden' };

  const current = getDemoIncomingRequestsFor(byUserId, now).find((r) => r.id === id);
  if (!current) return { ok: false, reason: 'not_found' };
  if (current.status !== 'pending') return { ok: false, reason: 'already_decided' };
  if (new Date(current.expiresAt).getTime() <= new Date(now).getTime()) {
    return { ok: false, reason: 'expired' };
  }
  const statusMap = { accept: 'accepted', decline: 'declined', block: 'blocked' } as const;
  const newStatus = statusMap[action];
  const key = demoConnectKey(byUserId, parsed.senderDemoId);
  demoConnectStore.set(key, { status: newStatus, decidedAt: now });
  return { ok: true, request: { ...current, status: newStatus, decidedAt: now } };
}
