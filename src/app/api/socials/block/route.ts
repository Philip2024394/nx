/**
 * POST /api/socials/block
 *   body: { userId: string }
 *   → { ok: true, purgedConversations: number, purgedMessages: number }
 *
 * Owner-sealed semantics (project_nex_profile_social_architecture
 * §6b, 2027-01-02):
 *
 *   • PURGE BOTH SIDES. Every message, every conversation between
 *     the caller and the target is deleted from disk. Not hidden.
 *   • BIDIRECTIONAL BLOCK. A persistent block record is written
 *     that prevents either user from re-connecting via
 *     /api/socials/connect, and (via firstMessageBlockReason
 *     extension) prevents a cold first-contact message either way.
 *   • The origin sidecars for any affected conversations are
 *     removed so a stale entry can't re-spawn a Socials header button.
 *
 * Auth: session cookie. Same-origin. Rate-limited.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { getOrCreateVisitor } from "@/lib/session/session";
import { getUser, __unsafe_loadStore, __unsafe_persistSoon } from "@/lib/data/store";
import { allow } from "@/lib/ratelimit";
import { checkSameOrigin } from "@/lib/security/same-origin";
import { addBlock, deleteOrigin } from "@/lib/socials/connections";

const Body = z.object({
  userId: z.string().min(1),
});

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: "forbidden_origin", reason: origin.reason },
      { status: 403 },
    );
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const me = await getOrCreateVisitor();
  if (!allow(`socials-block:${me.id}`, 20, 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  if (parsed.data.userId === me.id) {
    return NextResponse.json({ error: "self" }, { status: 403 });
  }

  const target = await getUser(parsed.data.userId);
  if (!target) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  // 1. Record the block first — even if the purge loop below runs
  //    into a transient issue, re-connection is refused.
  await addBlock(me.id, target.id);

  // 2. Purge every conversation between the pair, in either
  //    direction. We walk the store directly because the
  //    messages+conversations deletion needs to be a single atomic
  //    snapshot before the next write.
  const store = await __unsafe_loadStore();

  const affectedConvoIds: string[] = [];
  for (const convo of Object.values(store.conversations)) {
    const pair =
      (convo.ownerUserId === me.id && convo.visitorUserId === target.id) ||
      (convo.ownerUserId === target.id && convo.visitorUserId === me.id);
    if (pair) affectedConvoIds.push(convo.id);
  }

  let purgedMessages = 0;
  if (affectedConvoIds.length > 0) {
    const set = new Set(affectedConvoIds);
    for (const [mid, m] of Object.entries(store.messages)) {
      if (set.has(m.conversationId)) {
        delete store.messages[mid];
        purgedMessages += 1;
      }
    }
    for (const cid of affectedConvoIds) {
      delete store.conversations[cid];
      await deleteOrigin(cid);
    }
  }

  await __unsafe_persistSoon();

  return NextResponse.json({
    ok: true,
    purgedConversations: affectedConvoIds.length,
    purgedMessages,
  });
}
