/**
 * Private-chat relay endpoint (delivery acceleration only).
 *
 * M-1 (owner-sealed 2026-12-29): the previous 2026-12-28 two-tier
 * architecture (free → relay, paid → 409) has been removed. Friends
 * Chat architecture doctrine: "Subscription tier NEVER blocks personal
 * friend-to-friend communication." Both tiers may now publish here;
 * the relay is a live-delivery accelerator, NOT the source of truth.
 * Canonical durable history is persisted via /api/messages → Supabase
 * (Rule #1: database is authoritative). The server never decrypts the
 * ciphertext that flows through this route.
 *
 * Transport:
 *   GET  /api/chat/relay            → SSE subscription for the caller
 *                                      (recipient is always self).
 *   POST /api/chat/relay            → publish one RelayEnvelope.
 *   POST /api/chat/relay/ack        → handled separately in ./ack/route.ts
 *
 * Identity:
 *   The sender is bound to the authenticated visitor on the server.
 *   Clients cannot forge senderUserId — it is overwritten from the
 *   session cookie before publish.
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { getChatRelay, type RelayEnvelope } from '@/lib/chat/relay';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Open an SSE stream carrying envelopes addressed to the authenticated
 * visitor. Emits `event: envelope\ndata: <json>\n\n` frames plus a
 * periodic `: keepalive` comment so intermediaries don't idle-drop.
 */
export async function GET(req: Request): Promise<Response> {
  const visitor = await getVisitorOrNull();
  if (!visitor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  // M-1 (owner-sealed 2026-12-29): no tier gating on GET. Durable
  // history is read by the inbox from Supabase; this SSE stream is
  // live-delivery acceleration only (Rule #2).
  const relay = await getChatRelay();
  const abort = new AbortController();
  const onAbort = () => abort.abort();
  req.signal.addEventListener('abort', onAbort);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enc = new TextEncoder();
      // Open-frame comment so clients see headers immediately.
      controller.enqueue(enc.encode(`: open\n\n`));
      const keepalive = setInterval(() => {
        try {
          controller.enqueue(enc.encode(`: keepalive\n\n`));
        } catch {
          clearInterval(keepalive);
        }
      }, 20_000);

      try {
        for await (const env of relay.subscribe(visitor.id, abort.signal)) {
          const frame =
            `event: envelope\n` +
            `id: ${env.id}\n` +
            `data: ${JSON.stringify(env)}\n\n`;
          controller.enqueue(enc.encode(frame));
        }
      } catch {
        // swallow — closing the stream below is the signal.
      } finally {
        clearInterval(keepalive);
        req.signal.removeEventListener('abort', onAbort);
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      'connection': 'keep-alive',
      // Hint to Cloudflare / nginx to stream without buffering.
      'x-accel-buffering': 'no',
    },
  });
}

interface PublishBody {
  id?: unknown;
  recipientUserId?: unknown;
  ciphertext?: unknown;
  sentAtClientIso?: unknown;
  kind?: unknown;
}

/**
 * Publish an encrypted envelope to the relay. Enforces:
 *   • Caller is authenticated.
 *   • Payload shape is a RelayEnvelope.
 *   • senderUserId is server-stamped, never client-supplied.
 *
 * M-1 (owner-sealed 2026-12-29): no tier gating on publish. Both tiers
 * may publish to the relay for live delivery; durable persistence
 * happens via /api/messages (Rule #1). Relay is delivery acceleration,
 * NOT the source of truth (Rule #2).
 */
export async function POST(req: Request): Promise<Response> {
  const visitor = await getVisitorOrNull();
  if (!visitor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  let body: PublishBody;
  try {
    body = (await req.json()) as PublishBody;
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const id = typeof body.id === 'string' ? body.id : '';
  const recipientUserId =
    typeof body.recipientUserId === 'string' ? body.recipientUserId : '';
  const ciphertext =
    typeof body.ciphertext === 'string' ? body.ciphertext : '';
  const sentAtClientIso =
    typeof body.sentAtClientIso === 'string'
      ? body.sentAtClientIso
      : new Date().toISOString();
  const kind =
    body.kind === 'message' || body.kind === 'typing' || body.kind === 'ack'
      ? body.kind
      : undefined;

  if (!id || !recipientUserId || !ciphertext) {
    return NextResponse.json(
      { error: 'missing_fields', required: ['id', 'recipientUserId', 'ciphertext'] },
      { status: 400 },
    );
  }

  // Cheap caps — ciphertext is base64 of an E2E-encrypted payload; a
  // single envelope above ~64KB is almost certainly abuse rather than a
  // legitimate text/typing event. Media goes via R2 presigned URLs in
  // paid mode and via device-to-device transfer in free mode.
  if (ciphertext.length > 64 * 1024) {
    return NextResponse.json({ error: 'envelope_too_large' }, { status: 413 });
  }

  const envelope: RelayEnvelope = {
    id,
    senderUserId: visitor.id, // server-stamped
    recipientUserId,
    ciphertext,
    sentAtClientIso,
    ...(kind ? { kind } : {}),
  };

  const relay = await getChatRelay();
  const result = await relay.publish(envelope);
  if (!result.ok) {
    const status =
      result.error === 'unauthorized'
        ? 401
        : result.error === 'rate_limited'
          ? 429
          : 503;
    return NextResponse.json({ error: result.error }, { status });
  }
  return NextResponse.json(result, { status: 202 });
}
