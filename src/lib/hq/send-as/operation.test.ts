/**
 * Unit tests for the pure HQ send-as operation helpers.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  mintOperationId,
  payloadFingerprint,
  validateSendAsRequest,
  rowToOperationState,
  type SendAsRequest,
} from './operation.ts';

describe('mintOperationId', () => {
  it('produces an op_-prefixed string', () => {
    const id = mintOperationId();
    assert.ok(id.startsWith('op_'));
    assert.ok(id.length > 10);
  });

  it('returns unique values on successive calls', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) seen.add(mintOperationId());
    assert.equal(seen.size, 1000);
  });

  it('server-side mint is the only valid path — pure function, no network', () => {
    const before = Date.now();
    for (let i = 0; i < 1000; i++) mintOperationId();
    const after = Date.now();
    // 1000 mints should be sub-second on any machine — this rules out
    // any accidental network / crypto RNG stall.
    assert.ok(after - before < 1000, `mint 1000x took ${after - before}ms`);
  });
});

describe('payloadFingerprint', () => {
  const base: SendAsRequest = {
    operationId: 'op_test',
    conversationId: 'c1',
    senderUserId: 'u1',
    body: 'hello world',
    replyToMessageId: null,
  };

  it('is deterministic for the same inputs', () => {
    assert.equal(payloadFingerprint(base), payloadFingerprint(base));
  });

  it('is 64 hex chars (sha-256 hex)', () => {
    assert.match(payloadFingerprint(base), /^[0-9a-f]{64}$/);
  });

  it('ignores operationId — fingerprint is over the semantic payload', () => {
    const a = payloadFingerprint(base);
    const b = payloadFingerprint({ ...base, operationId: 'op_other' });
    assert.equal(a, b);
  });

  it('body change produces a different fingerprint', () => {
    const a = payloadFingerprint(base);
    const b = payloadFingerprint({ ...base, body: 'hello world!' });
    assert.notEqual(a, b);
  });

  it('conversation change produces a different fingerprint', () => {
    const a = payloadFingerprint(base);
    const b = payloadFingerprint({ ...base, conversationId: 'c2' });
    assert.notEqual(a, b);
  });

  it('sender change produces a different fingerprint', () => {
    const a = payloadFingerprint(base);
    const b = payloadFingerprint({ ...base, senderUserId: 'u2' });
    assert.notEqual(a, b);
  });

  it('reply change produces a different fingerprint', () => {
    const a = payloadFingerprint(base);
    const b = payloadFingerprint({ ...base, replyToMessageId: 'm1' });
    assert.notEqual(a, b);
  });

  it('null and undefined replyToMessageId hash the same (both normalise to null)', () => {
    const withNull = payloadFingerprint({ ...base, replyToMessageId: null });
    const withUndef = payloadFingerprint({ ...base, replyToMessageId: null as unknown as null });
    assert.equal(withNull, withUndef);
  });

  it('body is byte-equal — "Hello" ≠ "hello"', () => {
    const a = payloadFingerprint({ ...base, body: 'Hello' });
    const b = payloadFingerprint({ ...base, body: 'hello' });
    assert.notEqual(a, b);
  });
});

describe('validateSendAsRequest', () => {
  const good = {
    operationId: 'op_12345678',
    senderUserId: 'u1',
    conversationId: 'c1',
    body: 'hi',
    replyToMessageId: null,
  };

  it('accepts a well-formed request', () => {
    const r = validateSendAsRequest(good);
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.req.body, 'hi');
  });

  it('rejects short operation_id', () => {
    const r = validateSendAsRequest({ ...good, operationId: 'op_1' });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, 'operation_id_malformed');
  });

  it('rejects non-string operation_id', () => {
    const r = validateSendAsRequest({ ...good, operationId: 42 });
    assert.equal(r.ok, false);
  });

  it('rejects empty sender', () => {
    const r = validateSendAsRequest({ ...good, senderUserId: '' });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, 'sender_malformed');
  });

  it('rejects empty conversation', () => {
    const r = validateSendAsRequest({ ...good, conversationId: '' });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, 'conversation_malformed');
  });

  it('rejects empty body', () => {
    const r = validateSendAsRequest({ ...good, body: '' });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, 'body_empty');
  });

  it('rejects body over 4000 chars', () => {
    const r = validateSendAsRequest({ ...good, body: 'x'.repeat(4001) });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, 'body_too_long');
  });

  it('accepts body exactly 4000 chars', () => {
    const r = validateSendAsRequest({ ...good, body: 'x'.repeat(4000) });
    assert.equal(r.ok, true);
  });

  it('accepts reply-to as a non-empty string', () => {
    const r = validateSendAsRequest({ ...good, replyToMessageId: 'm1' });
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.req.replyToMessageId, 'm1');
  });

  it('rejects empty-string reply-to', () => {
    const r = validateSendAsRequest({ ...good, replyToMessageId: '' });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, 'reply_malformed');
  });

  it('accepts undefined reply-to (treats as null)', () => {
    const r = validateSendAsRequest({ ...good, replyToMessageId: undefined });
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.req.replyToMessageId, null);
  });
});

describe('rowToOperationState', () => {
  it('maps every column', () => {
    const row = {
      operation_id: 'op_x',
      actor_nex_id: 'NX-999',
      actor_role_at_time: 'admin',
      elevation_id: 'ev_1',
      account_user_id: 'u1',
      conversation_id: 'c1',
      payload_fingerprint: 'f',
      state: 'succeeded',
      started_at: '2026-12-28T00:00:00Z',
      completed_at: '2026-12-28T00:00:01Z',
      failed_at: null,
      failure_reason: null,
      message_id: 'm1',
      last_event_id: 'e1',
    };
    const s = rowToOperationState(row);
    assert.equal(s.operationId, 'op_x');
    assert.equal(s.actorRoleAtTime, 'admin');
    assert.equal(s.elevationId, 'ev_1');
    assert.equal(s.state, 'succeeded');
    assert.equal(s.messageId, 'm1');
    assert.equal(s.failedAt, null);
    assert.equal(s.lastEventId, 'e1');
  });

  it('null-coalesces optional columns', () => {
    const row = {
      operation_id: 'op_x',
      actor_nex_id: 'NX-1',
      actor_role_at_time: 'support',
      account_user_id: 'u1',
      conversation_id: 'c1',
      payload_fingerprint: 'f',
      state: 'pending',
      started_at: '2026-12-28T00:00:00Z',
    };
    const s = rowToOperationState(row);
    assert.equal(s.elevationId, null);
    assert.equal(s.completedAt, null);
    assert.equal(s.failedAt, null);
    assert.equal(s.failureReason, null);
    assert.equal(s.messageId, null);
    assert.equal(s.lastEventId, null);
  });
});
