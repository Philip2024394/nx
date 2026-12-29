/**
 * Free-tier private-chat relay endpoint.
 *
 * Owner-sealed two-tier architecture (2026-12-28):
 *   • Paid users   → messages persist via src/lib/chat/transactional.ts.
 *                    They must NOT use this route (POST returns 409).
 *   • Free users   → messages are relayed through a short-TTL encrypted
 *                    buffer. The server never decrypts the ciphertext.
 *                    Canonical history lives on the sender/recipient
 *                    device.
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
import { persistenceTarget, resolveTier } from '@/lib/tier/gate';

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

  const tier = (await resolveTier(visitor.id)).tier;
  // Paid users read from Supabase, not from the ephemeral relay — we
  // let them subscribe anyway (idempotent, empty stream) so a
  // mid-upgrade client doesn't race, but we do not require it.
  // No gating on GET; publish gate below is the authority.

  const relay = await getChatRelay();
  const abort = new AbortController();
  const onAbort = () => abort.abort();
  req.signal.addEventListener('abort', onAbort);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enc = new TextEncoder();
      // Open-frame comment so clients see headers immediately.
      controller.enqueue(enc.encode(`: open tier=${tier}\n\n`));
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
 *   • Caller tier is free (paid uses transactional path — 409).
 *   • Payload shape is a RelayEnvelope.
 *   • senderUserId is server-stamped, never client-supplied.
 */
export async function POST(req: Request): Promise<Response> {
  const visitor = await getVisitorOrNull();
  if (!visitor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const tier = (await resolveTier(visitor.id)).tier;
  const route = persistenceTarget('private-chat', tier);
  if (route !== 'device-relay') {
    // Paid user → must use /api/messages (Supabase transactional path).
    return NextResponse.json(
      { error: 'use_transactional_path', path: '/api/messages' },
      { status: 409 },
    );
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
