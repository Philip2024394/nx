/**
 * NEX Live — input validators. Server-side only; the UI performs the
 * same checks client-side for responsiveness but these are the
 * authoritative rules.
 */
import { z } from 'zod';

export const CAPTION_MAX = 2200;
export const COMMENT_MAX = 500;
export const CONNECT_MESSAGE_MAX = 280;
export const REPORT_CONTEXT_MAX = 500;
export const TAG_MAX = 20;

export const feedPostKindSchema = z.enum(['video', 'image', 'text']);
export const feedAudienceSchema = z.enum(['private', 'selected', 'contacts', 'public']);

/** Create-post payload. Media src/width/height are allowed to be null
 *  for text posts; the API route re-checks the invariant. */
export const createPostSchema = z.object({
  kind: feedPostKindSchema,
  caption: z.string().max(CAPTION_MAX).nullable().default(null),
  media: z.object({
    src: z.string().max(2048).nullable().default(null),
    mimeType: z.string().max(100).nullable().default(null),
    width: z.number().int().positive().max(10_000).nullable().default(null),
    height: z.number().int().positive().max(10_000).nullable().default(null),
    durationMs: z.number().int().nonnegative().max(10 * 60 * 1000).nullable().default(null),
    posterSrc: z.string().max(2048).nullable().default(null),
    backgroundColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .nullable()
      .default(null),
  }),
  music: z
    .object({
      trackId: z.string().min(1).max(200),
      label: z.string().min(1).max(200),
      startSec: z.number().nonnegative().max(60 * 60),
      durationSec: z.number().positive().max(10 * 60),
    })
    .nullable()
    .default(null),
  audience: feedAudienceSchema,
  audienceUserIds: z.array(z.string().min(1).max(64)).max(500).default([]),
});

export type CreatePostInput = z.infer<typeof createPostSchema>;

export const updatePostSchema = z.object({
  caption: z.string().max(CAPTION_MAX).nullable().optional(),
  audience: feedAudienceSchema.optional(),
  audienceUserIds: z.array(z.string().min(1).max(64)).max(500).optional(),
});

export const addCommentSchema = z.object({
  body: z.string().min(1).max(COMMENT_MAX),
});

export const editCommentSchema = z.object({
  body: z.string().min(1).max(COMMENT_MAX),
});

export const createConnectSchema = z.object({
  recipientUserId: z.string().min(1).max(64),
  sourcePostId: z.string().min(1).max(64).nullable().default(null),
  message: z.string().max(CONNECT_MESSAGE_MAX).nullable().default(null),
});

export const decideConnectSchema = z.object({
  action: z.enum(['accept', 'decline', 'withdraw', 'block']),
});

export const feedReportReasonSchema = z.enum([
  'spam',
  'harassment',
  'nudity',
  'violence',
  'illegal',
  'self_harm',
  'misinformation',
  'impersonation',
  'other',
]);

export const reportPostSchema = z.object({
  reason: feedReportReasonSchema,
  context: z.string().max(REPORT_CONTEXT_MAX).nullable().default(null),
});

export const setBlockSchema = z.object({
  blockedUserId: z.string().min(1).max(64),
  value: z.boolean(),
});

export const setSaveSchema = z.object({
  value: z.boolean(),
});

export const setFollowSchema = z.object({
  creatorUserId: z.string().min(1).max(64),
  value: z.boolean(),
});

export const notInterestedSchema = z
  .object({
    targetUserId: z.string().min(1).max(64).nullable().default(null),
    postId: z.string().min(1).max(64).nullable().default(null),
  })
  .refine((v) => v.targetUserId || v.postId, {
    message: 'either targetUserId or postId is required',
  });

export const feedTabSchema = z.enum(['for_you', 'subscribing', 'creator_hire']);

/** Hard invariant — text posts must have null media.src; video/image
 *  posts must have a non-null src. The schema.refine makes this
 *  reportable in one place. */
export function validateMediaShape(input: CreatePostInput): { ok: true } | { ok: false; reason: string } {
  if (input.kind === 'text') {
    if (input.media.src !== null) return { ok: false, reason: 'text_posts_cannot_have_media_src' };
    if (!input.caption || input.caption.trim().length === 0) {
      return { ok: false, reason: 'text_posts_require_caption' };
    }
  } else {
    if (input.media.src === null) return { ok: false, reason: 'media_src_required' };
  }
  if (input.audience === 'selected' && input.audienceUserIds.length === 0) {
    return { ok: false, reason: 'selected_audience_requires_user_ids' };
  }
  return { ok: true };
}
