/**
 * Vault unlock session — SERVER ONLY.
 *
 * A short-lived HMAC-signed cookie that records a successful PIN unlock
 * for a specific NEX identity. Independent of the HMAC application
 * session cookie `nex_sid`: the Vault unlock cookie only ever grants
 * Vault access, and expires on inactivity.
 *
 * Signature uses a derived secret (hash of NEX_SESSION_SECRET + a Vault
 * salt) so Vault unlock tokens are domain-separated from session cookies.
 */
import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { getSessionSecret } from '../session/secret';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

const COOKIE_NAME = 'nex_vault_unlock';
const UNLOCK_TTL_SECONDS = 5 * 60; // 5 min inactivity window
const DOMAIN_SEPARATOR = 'nex-vault-unlock-v1';

function derivedKey(): string {
  return createHmac('sha256', getSessionSecret())
    .update(DOMAIN_SEPARATOR)
    .digest('base64url');
}

function sign(payload: string): string {
  return createHmac('sha256', derivedKey()).update(payload).digest('base64url');
}

interface UnlockPayload {
  o: string;    // owner id
  e: number;    // expiresAt (unix seconds)
}

export interface UnlockRead {
  ownerId: string;
  expiresAtSeconds: number;
}

export async function issueUnlock(ownerId: string): Promise<UnlockRead> {
  const exp = Math.floor(Date.now() / 1000) + UNLOCK_TTL_SECONDS;
  const payload: UnlockPayload = { o: ownerId, e: exp };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const mac = sign(body);
  const value = `${body}.${mac}`;

  const jar = await cookies();
  jar.set(COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: UNLOCK_TTL_SECONDS,
  });

  return { ownerId, expiresAtSeconds: exp };
}

export async function clearUnlock(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
}

export async function readUnlock(expectedOwnerId: string): Promise<UnlockRead | null> {
  const jar = await cookies();
  const raw = jar.get(COOKIE_NAME)?.value;
  if (!raw) return null;

  const dot = raw.lastIndexOf('.');
  if (dot < 0) return null;
  const body = raw.slice(0, dot);
  const mac = raw.slice(dot + 1);

  const expected = sign(body);
  try {
    const a = Buffer.from(mac, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return null;
    if (!timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }

  let payload: UnlockPayload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (payload.o !== expectedOwnerId) return null;
  if (!Number.isFinite(payload.e) || payload.e <= Math.floor(Date.now() / 1000)) return null;
  return { ownerId: payload.o, expiresAtSeconds: payload.e };
}
