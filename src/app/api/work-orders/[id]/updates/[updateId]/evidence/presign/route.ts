/**
 * POST /api/work-orders/:id/updates/:updateId/evidence/presign
 *
 * Presign-then-commit evidence upload, step 2 of the §9.3 sequence
 * documented in WORK-ORDER-SYSTEM.md:
 *   1. Client POSTs intent here.
 *   2. Server verifies: (a) caller is the creator on the work_order,
 *      (b) work_order status accepts evidence, (c) MIME is allow-listed.
 *   3. Server issues a signed Supabase Storage upload URL + storage_path.
 *   4. Client uploads directly to Storage.
 *   5. Client calls commit_work_order_evidence() RPC via the server to
 *      record metadata. Un-committed objects are swept by an orphan job
 *      after 30 min (operational owner).
 *
 * Status: route stub. Returns 503 until the canonical Supabase project is
 * bound; then the Storage createSignedUploadUrl call runs end-to-end.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { getOrCreateVisitor } from "@/lib/session/session";
import { checkSameOrigin } from "@/lib/security/same-origin";
import { adminOrNull } from "@/lib/server/supabase-admin";

const EVIDENCE_BUCKET = "work-order-evidence";

// MIME allow-list. v1: images + PDF + mp4 + plain text. Owner may extend
// under S-WO-4 (evidence MIME whitelist) — this constant is the single
// source of truth until that decision lands.
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "video/mp4",
  "text/plain",
]);

const Body = z.object({
  fileName: z.string().min(1).max(200),
  contentType: z.string().min(1),
  sizeBytes: z.number().int().positive().max(50 * 1024 * 1024),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; updateId: string }> },
): Promise<Response> {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: "forbidden_origin", reason: origin.reason },
      { status: 403 },
    );
  }
  const { id, updateId } = await context.params;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body", issues: parsed.error.issues }, { status: 400 });
  }
  if (!ALLOWED_MIME.has(parsed.data.contentType)) {
    return NextResponse.json({ error: "mime_not_allowed", contentType: parsed.data.contentType }, { status: 415 });
  }

  const visitor = await getOrCreateVisitor();
  const client = adminOrNull();
  if (!client) {
    return NextResponse.json(
      {
        error: "supabase_not_bound",
        message:
          "Work Order evidence uploads require the canonical Supabase project to be bound. Owner approval pending.",
      },
      { status: 503 },
    );
  }

  // Participation check at the application boundary — the storage policy
  // in 0023 is a read guard; writes are gated by service-role issuing the
  // signed URL only after this check. We query work_orders directly
  // (admin client bypasses RLS) and reject with 404 (no enumeration).
  const { data: wo, error: woErr } = await client
    .from("work_orders")
    .select("id, creator_user_id, status")
    .eq("id", id)
    .maybeSingle();
  if (woErr || !wo) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if ((wo as { creator_user_id: string }).creator_user_id !== visitor.id) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const status = (wo as { status: string }).status;
  if (!["in_progress", "overdue_awaiting_response", "changes_requested"].includes(status)) {
    return NextResponse.json({ error: "work_order_not_in_evidence_accepting_state" }, { status: 409 });
  }

  const storagePath = `${id}/${updateId}/${crypto.randomUUID()}-${encodeURIComponent(parsed.data.fileName)}`;
  const { data: signed, error: signErr } = await client.storage
    .from(EVIDENCE_BUCKET)
    .createSignedUploadUrl(storagePath);
  if (signErr || !signed) {
    return NextResponse.json({ error: "presign_failed", detail: signErr?.message }, { status: 500 });
  }

  return NextResponse.json({
    uploadUrl: signed.signedUrl,
    token: signed.token,
    storageBucket: EVIDENCE_BUCKET,
    storagePath,
    // After upload, the client POSTs to /api/work-orders/:id/updates/:updateId/evidence/commit
    // which calls commit_work_order_evidence() (migrations/0023).
  });
}
