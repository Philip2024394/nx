/**
 * Cheap counter for the Contacts icon badge.
 *
 *   GET /api/contacts/unread → { incoming: <number> }
 *
 * Only incoming PENDING invitations count. Accepted contacts and the
 * caller's own outgoing pending do not. Kept separate from /api/contacts
 * so the poll payload stays trivial.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { listIncomingContactRequests } from '@/lib/data/store';

export async function GET() {
  const me = await getOrCreateVisitor();
  const incoming = await listIncomingContactRequests(me.id);
  return NextResponse.json({ incoming: incoming.length });
}
