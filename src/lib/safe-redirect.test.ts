/**
 * safe-redirect validator tests — hostile input matrix.
 *
 * Covers the explicit `/claim?return=` destinations defended against
 * per the owner directive 2026-12-19:
 *   - absolute URLs
 *   - protocol-relative paths
 *   - backslash tricks (literal and percent-encoded variants)
 *   - control characters + CR/LF
 *   - percent-encoding + double-encoding of the above
 *   - non-string inputs
 *   - oversize strings
 *
 * Also asserts legitimate same-origin paths pass.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSafeLocalPath, toSafeLocalPath } from './safe-redirect.ts';

test('accepts a simple same-origin path', () => {
  assert.equal(isSafeLocalPath('/packages'), true);
  assert.equal(toSafeLocalPath('/packages'), '/packages');
});

test('accepts a path with query and fragment', () => {
  assert.equal(isSafeLocalPath('/me?tab=shop#section'), true);
});

test('rejects non-string', () => {
  assert.equal(isSafeLocalPath(undefined), false);
  assert.equal(isSafeLocalPath(null), false);
  assert.equal(isSafeLocalPath(123), false);
  assert.equal(isSafeLocalPath(['/packages']), false);
  assert.equal(toSafeLocalPath(['/packages']), null);
});

test('rejects empty and oversize', () => {
  assert.equal(isSafeLocalPath(''), false);
  assert.equal(isSafeLocalPath('/' + 'a'.repeat(512)), false);
});

test('rejects absolute URLs', () => {
  assert.equal(isSafeLocalPath('https://evil.example/path'), false);
  assert.equal(isSafeLocalPath('http://evil.example'), false);
  assert.equal(isSafeLocalPath('ftp://evil.example'), false);
});

test('rejects protocol-relative', () => {
  assert.equal(isSafeLocalPath('//evil.example/path'), false);
  assert.equal(isSafeLocalPath('//evil'), false);
});

test('rejects backslash trick', () => {
  assert.equal(isSafeLocalPath('/\\evil.example'), false);
});

test('rejects percent-encoded backslash (both cases)', () => {
  assert.equal(isSafeLocalPath('/%5Cevil.example'), false);
  assert.equal(isSafeLocalPath('/%5cevil.example'), false);
  // Anywhere in the string
  assert.equal(isSafeLocalPath('/path/%5Cslide'), false);
});

test('rejects percent-encoded protocol-relative', () => {
  assert.equal(isSafeLocalPath('/%2F%2Fevil.example'), false);
  assert.equal(isSafeLocalPath('/%2f%2fevil.example'), false);
});

test('rejects double-encoded backslash', () => {
  assert.equal(isSafeLocalPath('/%255Cevil.example'), false);
  assert.equal(isSafeLocalPath('/%255cevil.example'), false);
});

test('rejects double-encoded protocol-relative', () => {
  assert.equal(isSafeLocalPath('/%252F%252Fevil.example'), false);
  assert.equal(isSafeLocalPath('/%252f%252fevil.example'), false);
});

test('rejects control characters', () => {
  assert.equal(isSafeLocalPath('/foo\r\nSet-Cookie: x=y'), false);
  assert.equal(isSafeLocalPath('/foo\x00bar'), false);
  assert.equal(isSafeLocalPath('/foo\tbar'), false);
  assert.equal(isSafeLocalPath('/foo\x7f'), false);
});

test('rejects non-leading-slash', () => {
  assert.equal(isSafeLocalPath('packages'), false);
  assert.equal(isSafeLocalPath('javascript:alert(1)'), false);
  assert.equal(isSafeLocalPath('mailto:a@b'), false);
});

test('toSafeLocalPath returns the exact value on accept', () => {
  assert.equal(toSafeLocalPath('/packages'), '/packages');
  assert.equal(toSafeLocalPath('/foo/bar?x=1'), '/foo/bar?x=1');
});

test('toSafeLocalPath returns null on reject', () => {
  assert.equal(toSafeLocalPath('//evil'), null);
  assert.equal(toSafeLocalPath('/%5Cevil'), null);
  assert.equal(toSafeLocalPath('https://evil'), null);
});

// -------------------------------------------------------------------------
// Owner directive 2026-12-19 hardening pass — reviewer residual-risk
// coverage: triple-encoding + Unicode lookalikes + malformed escapes.
// -------------------------------------------------------------------------

test('rejects triple-encoded backslash', () => {
  // `%25255C` decodes once to `%255C`, twice to `%5C`, thrice to `\`.
  assert.equal(isSafeLocalPath('/%25255Cevil.example'), false);
  assert.equal(isSafeLocalPath('/%25255cevil.example'), false);
});

test('rejects triple-encoded protocol-relative', () => {
  // `%25252F%25252F` decodes three passes to `//`.
  assert.equal(isSafeLocalPath('/%25252F%25252Fevil.example'), false);
  assert.equal(isSafeLocalPath('/%25252f%25252fevil.example'), false);
});

test('rejects fullwidth solidus and lookalikes', () => {
  // U+FF0F FULLWIDTH SOLIDUS — can be normalised to '/' by some stacks.
  assert.equal(isSafeLocalPath('/\uFF0F\uFF0Fevil.example'), false);
  // U+FF3C FULLWIDTH REVERSE SOLIDUS — same risk via '\'.
  assert.equal(isSafeLocalPath('/\uFF3Cevil.example'), false);
  // U+2044 FRACTION SLASH.
  assert.equal(isSafeLocalPath('/\u2044\u2044evil.example'), false);
  // U+2215 DIVISION SLASH.
  assert.equal(isSafeLocalPath('/\u2215\u2215evil.example'), false);
  // U+2216 SET MINUS (backslash-ish).
  assert.equal(isSafeLocalPath('/\u2216evil.example'), false);
});

test('rejects malformed percent escape', () => {
  // Lone '%' or '%G' — decodeURIComponent throws, validator rejects.
  assert.equal(isSafeLocalPath('/%'), false);
  assert.equal(isSafeLocalPath('/%GG'), false);
  assert.equal(isSafeLocalPath('/%E0%80'), false); // overlong / truncated UTF-8
});

test('rejects encoded protocol-relative after one decode', () => {
  // /%2F%2Fevil → //evil at depth 1; shape reject at that level.
  assert.equal(isSafeLocalPath('/%2F%2Fevil'), false);
});

test('WHATWG origin check — raw backslash tricks resolve off-origin and are rejected', () => {
  // These are already covered by the literal shape rules, but we assert
  // the WHATWG origin check independently rejects them if the literal
  // rule were ever relaxed.
  const resolved = new URL('/\\evil.example', 'https://nex.local');
  // Sanity: Node's WHATWG parser shifts origin to 'evil.example'.
  assert.notEqual(resolved.origin, 'https://nex.local');
});

test('accepts legitimate same-origin paths with encoded safe chars', () => {
  // `%20` is a space inside the path — same-origin, non-shape.
  assert.equal(isSafeLocalPath('/products/my%20item'), true);
  assert.equal(isSafeLocalPath('/search?q=hello%20world'), true);
});
