/**
 * Alert delivery — integration against a local HTTP server.
 *
 * Owner 2026-12-22 verification V5:
 *   • Deliver fatal / critical / security payloads.
 *   • Timeout when the webhook stalls.
 *   • Unavailable webhook (connection refused / bogus host) never throws.
 *   • Malformed response body does not crash the dispatcher.
 *   • Redaction holds end-to-end (bearer / email / stripe-secret).
 *
 * No live production destination is used. Every request terminates at
 * a loopback server bound to an ephemeral port.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dispatchAlert } from './error-logger-alert-dispatch.ts';
import { buildAlertPayload, type Severity } from './error-logger-pure.ts';

interface Captured {
  method: string;
  path: string;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

function startServer(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
): Promise<{ url: string; server: Server; captured: Captured[] }> {
  return new Promise((resolve) => {
    const captured: Captured[] = [];
    const server = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c.toString()));
      req.on('end', () => {
        captured.push({
          method: req.method ?? 'GET',
          path: req.url ?? '/',
          headers: req.headers,
          body,
        });
        handler(req, res);
      });
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({ url: `http://127.0.0.1:${addr.port}/webhook`, server, captured });
    });
  });
}

function stop(server: Server): Promise<void> {
  return new Promise((r) => server.close(() => r()));
}

async function deliver(url: string, severity: Severity, overrides?: Partial<Parameters<typeof buildAlertPayload>[0]>) {
  const payload = buildAlertPayload({
    correlation_id: 'cid-123',
    route: '/api/test',
    error_code: 'test_error',
    error_message: 'something broke',
    severity,
    ...overrides,
  });
  await dispatchAlert(url, payload, 3000);
}

test('fatal payload is delivered to the webhook', async () => {
  const { url, server, captured } = await startServer((_req, res) => {
    res.writeHead(200);
    res.end('ok');
  });
  try {
    await deliver(url, 'fatal');
    assert.equal(captured.length, 1);
    const sent = captured[0];
    assert.ok(sent);
    assert.equal(sent.method, 'POST');
    assert.equal(sent.headers['content-type'], 'application/json');
    const body = JSON.parse(sent.body);
    assert.equal(body.severity, 'fatal');
    assert.equal(body.correlation_id, 'cid-123');
    assert.equal(body.route, '/api/test');
    assert.equal(body.source, 'nex-hq-error-log');
  } finally {
    await stop(server);
  }
});

test('critical and security severities both reach the webhook', async () => {
  const { url, server, captured } = await startServer((_req, res) => {
    res.writeHead(200);
    res.end();
  });
  try {
    await deliver(url, 'critical');
    await deliver(url, 'security');
    assert.equal(captured.length, 2);
    assert.equal(JSON.parse(captured[0]!.body).severity, 'critical');
    assert.equal(JSON.parse(captured[1]!.body).severity, 'security');
  } finally {
    await stop(server);
  }
});

test('timeout: dispatcher returns within the deadline when the server stalls', async () => {
  // Server accepts the connection but never responds.
  const { url, server } = await startServer(() => {
    /* intentionally stall */
  });
  try {
    const start = Date.now();
    await dispatchAlert(
      url,
      buildAlertPayload({ correlation_id: 'cid-stall', error_message: 'x', severity: 'fatal' }),
      150, // short timeout
    );
    const elapsed = Date.now() - start;
    // Should return shortly after the timeout, well below 3s.
    assert.ok(elapsed < 1500, `expected <1500ms, got ${elapsed}ms`);
  } finally {
    await stop(server);
  }
});

test('unavailable webhook: connection refused does not throw', async () => {
  // Port 1 is reserved and will refuse. The dispatcher must swallow.
  await dispatchAlert(
    'http://127.0.0.1:1/nowhere',
    buildAlertPayload({ correlation_id: 'cid-404', error_message: 'x', severity: 'fatal' }),
    500,
  );
  // Reaching this line is the assertion — no throw.
  assert.ok(true);
});

test('bogus host: DNS failure does not throw', async () => {
  await dispatchAlert(
    'http://this-host-should-not-resolve-nex-hq.invalid/webhook',
    buildAlertPayload({ correlation_id: 'cid-dns', error_message: 'x', severity: 'fatal' }),
    500,
  );
  assert.ok(true);
});

test('empty url: dispatcher is a no-op', async () => {
  await dispatchAlert(
    '',
    buildAlertPayload({ correlation_id: 'cid-empty', error_message: 'x', severity: 'fatal' }),
    500,
  );
  assert.ok(true);
});

test('malformed response (invalid JSON / weird headers) does not throw', async () => {
  const { url, server } = await startServer((_req, res) => {
    res.writeHead(500, { 'content-type': 'nope/garbage' });
    res.end('<<<not json>>>');
  });
  try {
    await dispatchAlert(
      url,
      buildAlertPayload({ correlation_id: 'cid-500', error_message: 'x', severity: 'critical' }),
      1000,
    );
    assert.ok(true); // reached only if dispatcher swallowed the oddness
  } finally {
    await stop(server);
  }
});

test('redaction holds end-to-end: bearer token not present in wire payload', async () => {
  const { url, server, captured } = await startServer((_req, res) => {
    res.writeHead(200);
    res.end();
  });
  try {
    await deliver(url, 'security', {
      error_message: 'Request failed with Bearer eyJsensitive_token_payload_1234567890',
    });
    const body = captured[0]!.body;
    assert.ok(!body.includes('eyJsensitive_token_payload_1234567890'), 'bearer leaked');
    assert.ok(body.includes('[REDACTED]'));
  } finally {
    await stop(server);
  }
});

test('redaction holds end-to-end: email is partially masked', async () => {
  const { url, server, captured } = await startServer((_req, res) => {
    res.writeHead(200);
    res.end();
  });
  try {
    await deliver(url, 'fatal', { error_message: 'owner alice@example.com failed' });
    const body = captured[0]!.body;
    assert.ok(!body.includes('alice@example.com'));
    assert.ok(body.includes('[REDACTED]@example.com'));
  } finally {
    await stop(server);
  }
});

test('redaction holds end-to-end: stripe-style secret stripped', async () => {
  const { url, server, captured } = await startServer((_req, res) => {
    res.writeHead(200);
    res.end();
  });
  try {
    await deliver(url, 'critical', {
      error_message: 'invoice failed sk_live_1234567890abcdefghij',
    });
    const body = captured[0]!.body;
    assert.ok(!body.includes('sk_live_1234567890abcdefghij'));
  } finally {
    await stop(server);
  }
});

test('long message is truncated to 200 chars in the wire payload', async () => {
  const { url, server, captured } = await startServer((_req, res) => {
    res.writeHead(200);
    res.end();
  });
  try {
    await deliver(url, 'fatal', { error_message: 'x'.repeat(2000) });
    const body = JSON.parse(captured[0]!.body);
    assert.ok(typeof body.message === 'string');
    assert.ok(body.message.length <= 200, `message length ${body.message.length} > 200`);
  } finally {
    await stop(server);
  }
});
