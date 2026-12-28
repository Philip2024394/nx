/**
 * DELETE /api/hq/posts/[postId]
 *
 * Soft-delete (lifecycle='removed') a Live feed post authored by an
 * HQ-managed creator.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/hq/server/require-admin';
import {
  getHqManagedUser,
  softDeleteHqLivePost,
} from '@/lib/hq/accounts/store';
import { getPost } from '@/lib/live/store';
import { appendHqAuditEvent } from '@/lib/hq/audit/write';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ postId: string }> },
): Promise<NextResponse> {
  const { postId } = await params;
  const admin = await requireAdmin(req, { permission: 'hq:posts:delete' });
  if (!admin.ok) return admin.response;
  const post = await getPost(postId);
  if (!post) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const creator = await getHqManagedUser(post.creatorUserId);
  if (!creator) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const ok = await softDeleteHqLivePost(postId, admin.ctx.user.id);
  if (!ok) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  await appendHqAuditEvent({
    req,
    actorNexId: admin.ctx.user.id,
    actorRole: admin.ctx.role,
    action: 'post.deleted_by_hq',
    target: { table: 'live_posts', id: postId },
    details: { account_user_id: creator.id },
  });
  return NextResponse.json({ ok: true });
}
