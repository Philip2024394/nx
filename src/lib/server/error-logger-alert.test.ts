/**
 * Alert gating + redaction — owner 2026-12-22 extension.
 *
 * `shouldAlert()` controls which error-log rows reach the webhook.
 * `buildAlertPayload()` produces the exact JSON sent on the wire.
 *
 * These tests cover:
 *   • Every severity in ALERT_SEVERITIES triggers alerting.
 *   • Non-alerting severities with ALWAYS_ALERT_CODE_PREFIXES still alert.
 *   • Arbitrary error codes at 'warn' severity do NOT alert.
 *   • buildAlertPayload re-redacts the message (defence in depth).
 *   • buildAlertPayload caps the message at 200 chars.
 *   • buildAlertPayload preserves source + correlation_id + severity.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldAlert,
  buildAlertPayload,
  ALERT_SEVERITIES,
  ALWAYS_ALERT_CODE_PREFIXES,
  type Severity,
} from './error-logger-pure.ts';

test('shouldAlert: every member of ALERT_SEVERITIES triggers', () => {
  for (const sev of ALERT_SEVERITIES) {
    assert.equal(shouldAlert(sev as Severity, null), true, `expected ${sev} to alert`);
  }
});

test('shouldAlert: fatal/critical/security are included', () => {
  assert.equal(shouldAlert('fatal', null), true);
  assert.equal(shouldAlert('critical', null), true);
  assert.equal(shouldAlert('security', null), true);
});

test('shouldAlert: info/warn/error with no code do NOT alert', () => {
  assert.equal(shouldAlert('info', null), false);
  assert.equal(shouldAlert('warn', null), false);
  assert.equal(shouldAlert('error', null), false);
});

test('shouldAlert: error code with security_ prefix alerts at warn severity', () => {
  for (const prefix of ALWAYS_ALERT_CODE_PREFIXES) {
    assert.equal(
      shouldAlert('warn', prefix + 'anything'),
      true,
      `expected ${prefix}* to alert at warn`,
    );
  }
});

test('shouldAlert: unrelated error codes at warn do NOT alert', () => {
  assert.equal(shouldAlert('warn', 'validation_failed'), false);
  assert.equal(shouldAlert('warn', 'rate_limit_tripped'), false);
  assert.equal(shouldAlert('warn', null), false);
});

test('shouldAlert: security_ prefix on info severity still alerts', () => {
  assert.equal(shouldAlert('info', 'security_scan_signal'), true);
});

test('buildAlertPayload: preserves source + correlation + severity', () => {
  const p = buildAlertPayload({
    correlation_id: 'abc123',
    route: '/api/x',
    error_code: 'fatal_boom',
    error_message: 'something broke',
    severity: 'fatal',
  });
  assert.equal(p.source, 'nex-hq-error-log');
  assert.equal(p.correlation_id, 'abc123');
  assert.equal(p.severity, 'fatal');
  assert.equal(p.route, '/api/x');
  assert.equal(p.error_code, 'fatal_boom');
  assert.ok(typeof p.occurred_at === 'string' && p.occurred_at.length > 10);
});

test('buildAlertPayload: redacts bearer tokens that slipped into message', () => {
  const p = buildAlertPayload({
    correlation_id: 'c1',
    error_message: 'Request failed with Bearer eyJsupersecrettoken123456789',
    severity: 'critical',
  });
  assert.ok(!p.message.includes('eyJsupersecrettoken123456789'));
  assert.ok(p.message.includes('[REDACTED]'));
});

test('buildAlertPayload: redacts email addresses in message', () => {
  const p = buildAlertPayload({
    correlation_id: 'c1',
    error_message: 'owner alice@example.com failed',
    severity: 'critical',
  });
  assert.ok(!p.message.includes('alice@example.com'));
  assert.ok(p.message.includes('[REDACTED]@example.com'));
});

test('buildAlertPayload: redacts stripe-style secrets', () => {
  const p = buildAlertPayload({
    correlation_id: 'c1',
    error_message: 'invoice failed sk_live_1234567890abcdefghij',
    severity: 'critical',
  });
  assert.ok(!p.message.includes('sk_live_1234567890abcdefghij'));
  assert.ok(p.message.includes('[REDACTED]'));
});

test('buildAlertPayload: caps message at 200 chars', () => {
  const huge = 'x'.repeat(2000);
  const p = buildAlertPayload({
    correlation_id: 'c1',
    error_message: huge,
    severity: 'critical',
  });
  assert.ok(p.message.length <= 200);
});

test('buildAlertPayload: empty / missing message → "unknown_error"', () => {
  const p = buildAlertPayload({
    correlation_id: 'c1',
    error_message: '',
    severity: 'fatal',
  });
  assert.equal(p.message, 'unknown_error');
  const p2 = buildAlertPayload({
    correlation_id: 'c1',
    error_message: null,
    severity: 'fatal',
  });
  assert.equal(p2.message, 'unknown_error');
});

test('buildAlertPayload: route / error_code default to null', () => {
  const p = buildAlertPayload({
    correlation_id: 'c1',
    error_message: 'x',
    severity: 'security',
  });
  assert.equal(p.route, null);
  assert.equal(p.error_code, null);
});

test('buildAlertPayload: payload shape has exactly the expected keys', () => {
  const p = buildAlertPayload({
    correlation_id: 'c1',
    error_message: 'ok',
    severity: 'fatal',
  });
  assert.deepEqual(
    Object.keys(p).sort(),
    ['correlation_id', 'error_code', 'message', 'occurred_at', 'route', 'severity', 'source'].sort(),
  );
});
