/**
 * GET /api/supabase/health — read-only diagnostic.
 *
 * Confirms, from inside the Next.js runtime, that:
 *   1. The Supabase env is loaded and internally consistent (URL ↔ ref).
 *   2. GoTrue (auth) responds.
 *   3. Storage responds and reports bucket count.
 *   4. Our expected `users` table is / is not visible — a probe for
 *      whether migration 0001_init.sql has been applied yet.
 *
 * The response intentionally echoes the project ref only — never the
 * anon key, never the full URL beyond the ref — so diagnostic output
 * can be shared without leaking secrets.
 *
 * Dev-only tone: this is a thin health probe, not a production-grade
 * status endpoint. Remove or gate behind a feature flag before deploy.
 */
import { NextResponse } from 'next/server';
import { supabaseEnvOrNull } from '@/lib/supabase/env';
import { authHealth, listBuckets, selectOne } from '@/lib/supabase/rest';

export const dynamic = 'force-dynamic';

export async function GET() {
  const env = supabaseEnvOrNull();
  if (!env) {
    return NextResponse.json({
      configured: false,
      reason: 'supabase_env_absent_or_mismatched',
    }, { status: 503 });
  }

  const [auth, buckets, usersTable] = await Promise.all([
    authHealth().catch((e: Error) => ({ ok: false, status: 0, data: null, error: { message: e.message } })),
    listBuckets().catch((e: Error) => ({ ok: false, status: 0, data: null, error: { message: e.message } })),
    selectOne<{ id: string }>('users').catch((e: Error) => ({ ok: false, status: 0, data: null, error: { message: e.message } })),
  ]);

  return NextResponse.json({
    configured: true,
    projectRef: env.projectRef,
    auth: {
      ok: auth.ok,
      status: auth.status,
      service: auth.data?.name ?? null,
      version: auth.data?.version ?? null,
      error: auth.error?.message ?? null,
    },
    storage: {
      ok: buckets.ok,
      status: buckets.status,
      bucketCount: Array.isArray(buckets.data) ? buckets.data.length : null,
      error: buckets.error?.message ?? null,
    },
    users_table: {
      ok: usersTable.ok,
      status: usersTable.status,
      // PGRST205 = "Could not find the table in the schema cache" — we
      // treat that as "migration not yet applied", distinct from a
      // transport-level failure.
      migrationApplied: usersTable.status !== 404,
      error: usersTable.error?.message ?? null,
    },
  });
}
