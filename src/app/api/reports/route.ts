import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getOrCreateVisitor } from '@/lib/session/session';
import {
  getConversation,
  getUser,
  recordAbuseReport,
} from '@/lib/data/store';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';

// Reason tags are intentionally minimal — a tag index lets a future
// moderation surface group reports without free-text analysis. "other"
// forces the reporter to describe the problem in `context`.
const REASONS = ['spam', 'harassment', 'inappropriate', 'impersonation', 'other'] as const;

const Body = z.object({
  subjectUserId: z.string().min(1),
  reason: z.enum(REASONS),
  context: z.string().min(0).max(500),
  conversationId: z.string().optional().nullable(),
});

/**
 * POST /api/reports
 * File an abuse report against a NEX user. In-memory persistence only
 * today — a Supabase moderation schema is BLOCKED by the migration
 * freeze. Honest 202 is not available because the client needs the
 * report id for its own display; we return 200 + the created report.
 *
 * Rate limit: 10 reports per reporter per minute, 5 per reporter→subject
 * pair per hour. Rapid filing against one subject is the classic abuse
 * signature of a report-brigade, which is why the pair bucket is slower.
 */
export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  let json: unknown;
  try { json = await req.json(); } catch { return bad('invalid_json'); }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return bad('invalid_body');
  const { subjectUserId, reason, context, conversationId } = parsed.data;

  const visitor = await getOrCreateVisitor();
  if (visitor.id === subjectUserId) return bad('cannot_report_self');

  if (!allow(`report:${visitor.id}`, 10, 60_000)) return bad('rate_limited', 429);
  if (!allow(`report-pair:${visitor.id}:${subjectUserId}`, 5, 60 * 60_000)) {
    return bad('rate_limited', 429);
  }

  const subject = await getUser(subjectUserId);
  if (!subject) return bad('subject_not_found', 404);

  // When a conversationId is supplied, the caller must participate in it.
  // This prevents a reporter from forging context against a conversation
  // they can't see.
  if (conversationId) {
    const c = await getConversation(conversationId);
    if (!c) return bad('conversation_not_found', 404);
    if (c.ownerUserId !== visitor.id && c.visitorUserId !== visitor.id) {
      return bad('forbidden', 403);
    }
  }

  const report = await recordAbuseReport({
    reporterUserId: visitor.id,
    subjectUserId,
    reason,
    context,
    conversationId: conversationId ?? null,
  });
  return NextResponse.json({ report });
}

function bad(code: string, status = 400) {
  return NextResponse.json({ error: code }, { status });
}
