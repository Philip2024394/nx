/**
 * POST /api/vault/lock — explicit lock (clear unlock cookie).
 *
 * Cheap, idempotent, always 200. Called by the UI "Lock vault" button
 * and by any navigation away that the client treats as sensitive.
 */
import { NextResponse } from 'next/server';
import { clearUnlock } from '@/lib/server/vault-unlock';
import { checkSameOrigin } from '@/lib/security/same-origin';

export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<NextResponse> {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }
  await clearUnlock();
  return NextResponse.json({ ok: true });
}
