/**
 * Unit tests for the chat transport implementations.
 *
 * Coverage:
 *   • `LocalOnlyTransport` always returns `{kind: 'local-only'}`.
 *   • `MessagesApiTransport`:
 *       - HTTP-2xx with a server id   → accepted
 *       - HTTP-2xx with unparsable body → accepted (serverMessageId: '')
 *       - HTTP 4xx/5xx                → failed with http_<code>
 *       - fetch throws                → offline with fetch_threw
 *       - attachment input            → failed, never touches fetch
 *
 * The test installs a scripted `globalThis.fetch` stub for the duration
 * of each case; it never makes a real network call.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

const {
  LocalOnlyTransport,
  MessagesApiTransport,
} = await import('./transport.ts');

type FetchStub = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function installFetch(stub: FetchStub): void {
  (globalThis as unknown as { fetch: FetchStub }).fetch = stub;
}
function uninstallFetch(): void {
  delete (globalThis as unknown as { fetch?: FetchStub }).fetch;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('LocalOnlyTransport: always returns local-only', async () => {
  const t = new LocalOnlyTransport();
  const r = await t.send({
    clientMessageId: 'x1',
    conversationId: 'c1',
    senderUserId: 'u1',
    body: 'hi',
  });
  assert.strictEqual(r.kind, 'local-only');
  assert.strictEqual(t.kind, 'local-only');
});

test('MessagesApiTransport: 2xx with server id → accepted', async () => {
  installFetch(async () => jsonResponse({ message: { id: 'srv_abc' } }, 201));
  try {
    const t = new MessagesApiTransport('owner_1');
    const r = await t.send({
      clientMessageId: 'x1',
      conversationId: 'c1',
      senderUserId: 'u1',
      body: 'ping',
    });
    assert.strictEqual(r.kind, 'accepted');
    if (r.kind === 'accepted') {
      assert.strictEqual(r.serverMessageId, 'srv_abc');
    }
  } finally {
    uninstallFetch();
  }
});

test('MessagesApiTransport: 2xx with unparsable body → accepted with empty id', async () => {
  installFetch(async () => new Response('not-json', { status: 200 }));
  try {
    const t = new MessagesApiTransport('owner_1');
    const r = await t.send({
      clientMessageId: 'x1',
      conversationId: 'c1',
      senderUserId: 'u1',
      body: 'ping',
    });
    assert.strictEqual(r.kind, 'accepted');
    if (r.kind === 'accepted') {
      assert.strictEqual(r.serverMessageId, '');
    }
  } finally {
    uninstallFetch();
  }
});

test('MessagesApiTransport: 4xx → failed with http_<code>', async () => {
  installFetch(async () => new Response('bad', { status: 403 }));
  try {
    const t = new MessagesApiTransport('owner_1');
    const r = await t.send({
      clientMessageId: 'x1',
      conversationId: 'c1',
      senderUserId: 'u1',
      body: 'nope',
    });
    assert.strictEqual(r.kind, 'failed');
    if (r.kind === 'failed') {
      assert.strictEqual(r.reason, 'http_403');
    }
  } finally {
    uninstallFetch();
  }
});

test('MessagesApiTransport: 5xx → failed with http_<code>', async () => {
  installFetch(async () => new Response('server exploded', { status: 500 }));
  try {
    const t = new MessagesApiTransport('owner_1');
    const r = await t.send({
      clientMessageId: 'x1',
      conversationId: 'c1',
      senderUserId: 'u1',
      body: 'boom',
    });
    assert.strictEqual(r.kind, 'failed');
    if (r.kind === 'failed') {
      assert.strictEqual(r.reason, 'http_500');
    }
  } finally {
    uninstallFetch();
  }
});

test('MessagesApiTransport: fetch throws → offline with reason', async () => {
  installFetch(async () => {
    throw new Error('ECONNREFUSED');
  });
  try {
    const t = new MessagesApiTransport('owner_1');
    const r = await t.send({
      clientMessageId: 'x1',
      conversationId: 'c1',
      senderUserId: 'u1',
      body: 'void',
    });
    assert.strictEqual(r.kind, 'offline');
    if (r.kind === 'offline') {
      assert.strictEqual(r.reason, 'fetch_threw');
    }
  } finally {
    uninstallFetch();
  }
});

test('MessagesApiTransport: AbortError is reported honestly as aborted', async () => {
  installFetch(async () => {
    const e = new Error('aborted');
    e.name = 'AbortError';
    throw e;
  });
  try {
    const t = new MessagesApiTransport('owner_1');
    const r = await t.send({
      clientMessageId: 'x1',
      conversationId: 'c1',
      senderUserId: 'u1',
      body: 'cancel',
    });
    assert.strictEqual(r.kind, 'offline');
    if (r.kind === 'offline') {
      assert.strictEqual(r.reason, 'aborted');
    }
  } finally {
    uninstallFetch();
  }
});

test('MessagesApiTransport: attachment input → failed, fetch never called', async () => {
  let fetchCalled = false;
  installFetch(async () => {
    fetchCalled = true;
    return new Response('{}', { status: 200 });
  });
  try {
    const t = new MessagesApiTransport('owner_1');
    const r = await t.send({
      clientMessageId: 'x1',
      conversationId: 'c1',
      senderUserId: 'u1',
      body: 'with file',
      attachment: { name: 'a.png', mimeType: 'image/png', sizeBytes: 123 },
    });
    assert.strictEqual(r.kind, 'failed');
    if (r.kind === 'failed') {
      assert.strictEqual(r.reason, 'attachments_not_supported_by_messages_api');
    }
    assert.strictEqual(
      fetchCalled,
      false,
      'attachment path must short-circuit before fetch',
    );
  } finally {
    uninstallFetch();
  }
});
