/**
 * GoTrue auth proxy helpers. Server-only.
 *
 * Browser clients should POST to the `/api/sample-2/auth/*` routes rather
 * than calling GoTrue directly — the anon key lives in a non-public env
 * var so we keep the auth-request boundary on the server.
 *
 * The helpers below wrap the three GoTrue REST endpoints we need:
 *   • `/auth/v1/signup`                 — create an email+password account
 *   • `/auth/v1/token?grant_type=password` — exchange credentials for a session
 *   • `/auth/v1/recover`                — send a password-reset email
 */
import { supabaseEnv } from './env';

export interface GoTrueUser {
  id: string;
  email: string;
  email_confirmed_at?: string | null;
}

export interface GoTrueSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  expires_at?: number;
  token_type: 'bearer';
  user: GoTrueUser;
}

export interface GoTrueError {
  message: string;
  code?: string;
  status?: number;
}

export type GoTrueResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: GoTrueError };

function headers(): Record<string, string> {
  const { anonKey } = supabaseEnv();
  return {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    'Content-Type': 'application/json',
  };
}

async function parse<T>(res: Response): Promise<GoTrueResult<T>> {
  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { message: text.slice(0, 200) };
    }
  }
  if (res.ok) {
    return { ok: true, data: (body ?? {}) as T };
  }
  const b = (body ?? {}) as { msg?: string; message?: string; error_description?: string; code?: string };
  const message =
    b.msg ??
    b.message ??
    b.error_description ??
    `supabase_auth_http_${res.status}`;
  return { ok: false, error: { message, code: b.code, status: res.status } };
}

export async function signInWithPassword(
  email: string,
  password: string,
): Promise<GoTrueResult<GoTrueSession>> {
  const { url } = supabaseEnv();
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ email, password }),
    cache: 'no-store',
  });
  return parse<GoTrueSession>(res);
}

export async function signUpWithPassword(
  email: string,
  password: string,
): Promise<GoTrueResult<GoTrueSession | GoTrueUser>> {
  const { url } = supabaseEnv();
  const res = await fetch(`${url}/auth/v1/signup`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ email, password }),
    cache: 'no-store',
  });
  return parse<GoTrueSession | GoTrueUser>(res);
}

export async function requestPasswordRecovery(
  email: string,
  redirectTo?: string,
): Promise<GoTrueResult<Record<string, never>>> {
  const { url } = supabaseEnv();
  const body: Record<string, unknown> = { email };
  if (redirectTo) body.redirect_to = redirectTo;
  const res = await fetch(`${url}/auth/v1/recover`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  return parse<Record<string, never>>(res);
}
