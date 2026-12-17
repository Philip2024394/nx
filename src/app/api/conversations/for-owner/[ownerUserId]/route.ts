import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { findOrCreateConversation, getUser, listMessages } from '@/lib/data/store';

/**
 * GET /api/conversations/for-owner/:ownerUserId
 * Returns the caller's conversation with that owner (if any) + messages.
 * Does NOT create a conversation — only returns existing data.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ ownerUserId: string }> }) {
  const { ownerUserId } = await params;
  const visitor = await getOrCreateVisitor();
  const owner = await getUser(ownerUserId);
  if (!owner) return NextResponse.json({ conversation: null, messages: [] });

  // Look up existing conversation without creating.
  const { getConversation } = await import('@/lib/data/store');
  // findOrCreate is what the store exposes; we can use it but conditionally.
  // To avoid an extra method, use the fact that findOrCreate is idempotent
  // and does NOT mutate if an identical pair already exists — but it DOES
  // create for new pairs. We instead inspect by listing.
  const { listInbox } = await import('@/lib/data/store');
  const list = await listInbox(owner.id);
  const existing = list.find((c) => c.visitorUserId === visitor.id) ?? null;
  if (!existing) return NextResponse.json({ conversation: null, messages: [] });
  // Author check: caller must be either owner or visitor on that conversation.
  if (existing.visitorUserId !== visitor.id && existing.ownerUserId !== visitor.id) {
    return NextResponse.json({ conversation: null, messages: [] });
  }
  const _check = await getConversation(existing.id);
  void _check;
  const messages = await listMessages(existing.id);
  return NextResponse.json({ conversation: existing, messages });
  // (The findOrCreate import above is unused when we read via listInbox — kept here)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  void findOrCreateConversation;
}
