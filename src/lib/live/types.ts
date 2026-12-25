/**
 * NEX Live — core domain types.
 *
 * NEX Live is a public, discoverable, TikTok-standard vertical feed of
 * short-form video / image / text posts owned by claimed NEX creators.
 * It is a NEW surface — distinct from:
 *   - NEX Status (24h ephemeral, audience-scoped, home strip)
 *   - Shop (listings, baskets, quotes)
 *   - Chat (private two-party conversations)
 *
 * Deliberate design rules (owner-sealed 2026-12-22):
 *   1. Public discovery — feed must reach beyond existing contacts.
 *   2. Contact control — like/view/follow/comment/Connect-request MUST
 *      NEVER auto-create a NEX contact. Acceptance of a 72-hour Connect
 *      request creates a contact ONLY after the recipient accepts,
 *      following existing NEX contact rules.
 *   3. Feed quality over gesture — reliability, performance, moderation
 *      matter more than the swipe.
 *
 * Owner-identity is the internal secure id (NexUser.id) — never phone,
 * never public slug. Media persistence is a boundary concern (Stripe
 * Connect + Supabase Storage both gated); this module expresses the
 * structural shape and the application layer swaps the storage adapter
 * when gates clear.
 */

/** Post kind. */
export type FeedPostKind = 'video' | 'image' | 'text';

/** Visibility ladder. `public` is the discovery feed; everything else is
 *  owner-scoped. Private Status content MUST NEVER enter `public`. */
export type FeedAudience = 'private' | 'selected' | 'contacts' | 'public';

/** Lifecycle. `removed` is a soft-delete tombstone — content + counts are
 *  preserved for audit but hidden everywhere. */
export type FeedLifecycle = 'draft' | 'published' | 'removed';

/** Media descriptor. For `text` posts, `src` is null and the caption
 *  carries the content. For `video`/`image`, `src` is a store-local key
 *  (today) / signed URL target (future Supabase Storage).
 *  `width`/`height` are mandatory so the player sizes the chassis before
 *  bytes arrive — avoids layout shift on a fullscreen feed. */
export interface FeedMedia {
  kind: FeedPostKind;
  src: string | null;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  /** Milliseconds; null for image/text. */
  durationMs: number | null;
  /** First-frame poster for video; null otherwise. */
  posterSrc: string | null;
  /** Dominant background for text posts and placeholder before decode. */
  backgroundColor: string | null;
}

/** Optional music overlay. Licensing is a HARD GATE — see the parallel
 *  memory `project_nex_status_workstream_2026_12_20` (0/8 licensing
 *  checklist). The schema carries the plumbing; the application layer
 *  refuses to attach a track until the owner marks the catalogue as
 *  licensed. */
export interface FeedMusicRef {
  /** NEX music catalogue id — scoped to the licensing table. */
  trackId: string;
  /** Display label (artist — title). */
  label: string;
  /** Seconds offset into the track at which playback starts. */
  startSec: number;
  /** Clip duration — the post may play a slice, not the whole track. */
  durationSec: number;
}

export interface FeedPost {
  id: string;
  /** Creator — internal secure id (NexUser.id). */
  creatorUserId: string;
  kind: FeedPostKind;
  caption: string | null;
  media: FeedMedia;
  /** Optional music overlay. Null when the post has no soundtrack. */
  music: FeedMusicRef | null;
  audience: FeedAudience;
  /** When audience === 'selected', the whitelist of NexUser ids allowed
   *  to view. Empty for other audiences. */
  audienceUserIds: string[];
  lifecycle: FeedLifecycle;
  /** Convenience counters — authoritative on the store rows below. */
  likeCount: number;
  commentCount: number;
  viewCount: number;
  shareCount: number;
  createdAt: string;
  publishedAt: string | null;
  removedAt: string | null;
}

/** A single viewer's like on a single post. One row per (postId, userId).
 *  Toggling off DELETES the row. */
export interface FeedReaction {
  postId: string;
  userId: string;
  kind: 'like';
  createdAt: string;
}

/** A single public comment on a post. Comments are an independent surface
 *  — they MUST NOT share storage or threading with private chat
 *  conversations (owner-sealed). Soft-delete for moderation. */
export interface FeedComment {
  id: string;
  postId: string;
  authorUserId: string;
  body: string;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  deletedBy: string | null;
}

/** One view row per (postId, viewerUserId). Repeat views update `lastAt`;
 *  do NOT append duplicate rows (keeps the JSON tidy and view counts
 *  monotonic). */
export interface FeedView {
  postId: string;
  viewerUserId: string;
  firstAt: string;
  lastAt: string;
}

/** 72-hour Connect request. This is a Live-scoped surface — separate from
 *  `ContactInvitation` (24-hour main contacts). Acceptance here follows
 *  the same contact-creation rules as the main invitation flow but is
 *  initiated from a Live post discovery context. */
export type ConnectRequestStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'withdrawn'
  | 'expired'
  | 'blocked';

export interface ConnectRequest {
  id: string;
  senderUserId: string;
  recipientUserId: string;
  /** The Live post the discovery happened from — optional (a Connect
   *  request can also be sent from a profile). */
  sourcePostId: string | null;
  /** Optional sender note. Capped at 280 chars server-side. */
  message: string | null;
  status: ConnectRequestStatus;
  createdAt: string;
  decidedAt: string | null;
  /** Exactly createdAt + 72h — server-authoritative. The recipient cannot
   *  accept after this moment. */
  expiresAt: string;
}

/** Per-post report. Dedup'd per (postId, reporterUserId). */
export interface FeedReport {
  id: string;
  postId: string;
  reporterUserId: string;
  reason: FeedReportReason;
  context: string | null;
  status: 'open' | 'actioned' | 'dismissed';
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export type FeedReportReason =
  | 'spam'
  | 'harassment'
  | 'nudity'
  | 'violence'
  | 'illegal'
  | 'self_harm'
  | 'misinformation'
  | 'impersonation'
  | 'other';

/** User-level Live block. Directional. Blocking X: hides X's content
 *  from feed; blocks X from commenting, Connecting, tipping, viewing
 *  blocker's Live content. Separate from any future global-block. */
export interface FeedBlock {
  blockerUserId: string;
  blockedUserId: string;
  createdAt: string;
}

/** Soft feed-ranking signal. Either targetUserId OR postId is set
 *  (not both). Both-null is invalid and rejected on write. */
export interface NotInterested {
  id: string;
  userId: string;
  targetUserId: string | null;
  postId: string | null;
  createdAt: string;
}

/** User save. `(userId, postId)` unique. */
export interface FeedSave {
  userId: string;
  postId: string;
  createdAt: string;
}

/** Creator tip record. Stripe Connect integration. Written ONLY after a
 *  confirmed Stripe payment-intent + transfer settles. The `/api/live/tip`
 *  boundary MUST refuse to insert rows from an un-verified client claim;
 *  until Stripe Connect is approved + wired, no rows are ever inserted. */
export type TipStatus = 'pending' | 'succeeded' | 'refunded' | 'failed';

export interface FeedTip {
  id: string;
  senderUserId: string;
  creatorUserId: string;
  postId: string | null;
  amountMinor: number;
  currency: string;
  stripePaymentIntent: string;
  stripeTransferId: string | null;
  status: TipStatus;
  createdAt: string;
  settledAt: string | null;
}

/** Which tab the viewer requested. `creator_hire` is only returned when a
 *  working NEX Hire backend exists — see owner directive 2026-12-23
 *  (header swap `matches` → `creator_hire`; "do NOT fake Matches" rule
 *  carries over — do NOT fake Creator Hire either). Until the Hire feed
 *  is real, the API returns `supported: false` and the UI dims the tab. */
export type FeedTab = 'for_you' | 'subscribing' | 'creator_hire';

/** The shape returned to the UI for one post. The `viewerState` block is
 *  per-request — it depends on who is asking. */
export interface FeedPostView {
  post: FeedPost;
  creator: {
    userId: string;
    displayName: string;
    slug: string | null;
    nexId: string;
    profileImage: string | null;
    tagline: string | null;
  };
  viewerState: {
    liked: boolean;
    saved: boolean;
    following: boolean;
    blockedByMe: boolean;
    reportedByMe: boolean;
    notInterested: boolean;
    pendingConnect: boolean;
  };
}
