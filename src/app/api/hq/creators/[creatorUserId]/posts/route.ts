/**
 * POST /api/hq/creators/[creatorUserId]/posts
 *
 * HQ create a Live feed post on behalf of an HQ-managed creator. Written
 * as `draft` lifecycle — must go through POST /api/hq/posts/[id]/publish
 * to become visible in the public feed.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireHqPermission } from '@/lib/hq/server/require-hq-permission';
import { createHqLivePost, type HqLivePostInput } from '@/lib/hq/accounts/store';
import { appendHqAuditEvent } from '@/lib/hq/audit/write';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const Body = z
  .object({
    kind: z.enum(['video', 'image', 'text']),
    caption: z.string().max(2000).nullable(),
    audience: z.enum(['public', 'contacts', 'selected', 'private']),
    audienceUserIds: z.array(z.string()).max(500).optional(),
    mediaSrc: z.string().nullable().optional(),
    mediaMime: z.string().nullable().optional(),
    mediaWidth: z.number().int().nullable().optional(),
    mediaHeight: z.number().int().nullable().optional(),
    mediaDurationMs: z.number().int().nullable().optional(),
    mediaBackgroundColor: z.string().nullable().optional(),
  })
  .strict();

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ creatorUserId: string }> },
): Promise<NextResponse> {
  const { creatorUserId } = await params;
  const gate = await requireHqPermission(req, {
    permission: 'hq:posts:write',
    targetUserId: creatorUserId,
  });
  if (!gate.ok) return gate.response;
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation', issues: parsed.error.issues }, { status: 400 });
  }
  const input: HqLivePostInput = parsed.data as HqLivePostInput;
  const post = await createHqLivePost(creatorUserId, input, gate.ctx.user.id);
  if (!post) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  await appendHqAuditEvent({
    req,
    actorNexId: gate.ctx.user.id,
    actorRole: gate.ctx.role,
    action: 'post.created_by_hq',
    target: { table: 'live_posts', id: post.id },
    details: { account_user_id: creatorUserId, kind: post.kind },
  });
  return NextResponse.json({ ok: true, post });
}
