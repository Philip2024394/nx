/**
 * Cloudflare Durable Objects chat relay — production transport.
 *
 * Fulfils the ChatRelay interface by routing publishes/subscribes
 * through a per-recipient Durable Object instance. Each DO holds the
 * recipient's short-lived envelope buffer and an active WebSocket
 * fan-out to any attached subscriber.
 *
 * SKELETON STATUS (2026-12-28, owner-sealed two-tier plan):
 *   This module is the binding point only. The actual Durable Object
 *   class (`NexChatMailbox`) is wired in a Cloudflare Worker and bound
 *   to the Pages / OpenNext deployment via `wrangler.toml` as
 *   `[[durable_objects.bindings]] name = "NEX_CHAT_DO"`. That binding
 *   is created as part of the deploy sequence (owner approval gate:
 *   "approve deploy"). Until then, this module intentionally fails
 *   fast in local dev — the `getChatRelay()` factory already prefers
 *   the LocalRelay when the DO binding is absent, so this file is
 *   never exercised locally.
 *
 * Interface is identical to LocalRelay — swapping is purely a
 * deployment-time binding decision.
 */
import {
  type ChatRelay,
  type PublishResult,
  type RelayEnvelope,
} from './index.ts';

interface ChatDurableNamespace {
  idFromName(name: string): { toString(): string };
  get(id: ReturnType<ChatDurableNamespace['idFromName']>): {
    fetch(url: string, init?: RequestInit): Promise<Response>;
  };
}

function ns(): ChatDurableNamespace {
  const bound = (globalThis as Record<string, unknown>).NEX_CHAT_DO as
    | ChatDurableNamespace
    | undefined;
  if (!bound) {
    throw new Error(
      'NEX_CHAT_DO_binding_missing: wire the Durable Object in wrangler.toml before using DurableObjectRelay',
    );
  }
  return bound;
}

export class DurableObjectRelay implements ChatRelay {
  async publish(envelope: RelayEnvelope): Promise<PublishResult> {
    if (!envelope.recipientUserId) {
      return { ok: false, error: 'unauthorized' };
    }
    const stub = ns().get(ns().idFromName(envelope.recipientUserId));
    const res = await stub.fetch('https://do/publish', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(envelope),
    });
    if (!res.ok) {
      return { ok: false, error: 'relay_unavailable' };
    }
    const j = (await res.json()) as PublishResult;
    return j;
  }

  async *subscribe(
    recipientUserId: string,
    signal: AbortSignal,
  ): AsyncIterable<RelayEnvelope> {
    const stub = ns().get(ns().idFromName(recipientUserId));
    const res = await stub.fetch('https://do/subscribe', {
      method: 'GET',
      headers: { accept: 'text/event-stream' },
      signal,
    });
    if (!res.body) return;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) return;
      buf += decoder.decode(value, { stream: true });
      // SSE framing: blank-line delimited events, 'data: <json>' lines.
      let idx = buf.indexOf('\n\n');
      while (idx >= 0) {
        const frame = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        const dataLine = frame.split('\n').find((l) => l.startsWith('data: '));
        if (dataLine) {
          const json = dataLine.slice(6);
          try {
            yield JSON.parse(json) as RelayEnvelope;
          } catch {
            // ignore malformed frame
          }
        }
        idx = buf.indexOf('\n\n');
      }
    }
  }

  async acknowledge(recipientUserId: string, envelopeId: string): Promise<void> {
    const stub = ns().get(ns().idFromName(recipientUserId));
    await stub.fetch('https://do/ack', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ envelopeId }),
    });
  }
}
