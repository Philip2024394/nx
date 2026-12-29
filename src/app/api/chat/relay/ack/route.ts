/**
 * Acknowledge receipt of a relayed envelope.
 *
 * Called by the recipient's device after the envelope has been
 * persisted locally. Causes the server to drop the envelope from its
 * short-TTL buffer so the recipient does not receive it twice if the
 * SSE stream reconnects.
 *
 * Idempotent: unknown envelope ids are silently accepted.
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { getChatRelay } from '@/lib/chat/relay';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface AckBody {
  envelopeId?: unknown;
}

export async function POST(req: Request): Promise<Response> {
  const visitor = await getVisitorOrNull();
  if (!visitor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  let body: AckBody;
  try {
    body = (await req.json()) as AckBody;
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const envelopeId = typeof body.envelopeId === 'string' ? body.envelopeId : '';
  if (!envelopeId) {
    return NextResponse.json({ error: 'missing_envelope_id' }, { status: 400 });
  }

  const relay = await getChatRelay();
  await relay.acknowledge(visitor.id, envelopeId);
  return NextResponse.json({ ok: true });
}
