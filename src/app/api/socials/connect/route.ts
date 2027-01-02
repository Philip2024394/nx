/**
 * POST /api/socials/connect
 *   body: { userId: string, intent: 'dating' | 'friends' | 'business' }
 *   → { conversationId, seeded: boolean, openerPreview: string | null }
 *
 * End-to-end Socials connect handler. Given a target user and an
 * intent (the discovery tab the caller was on), this endpoint:
 *
 *   1. validates the target has the intent ENABLED server-side;
 *   2. refuses if either user has blocked the other;
 *   3. resolves (or creates) a single conversation for the pair via
 *      `findOrCreateConversationTransactional`;
 *   4. seeds the thread with one auto-opener from
 *      `pickOpener(intent)` — first connect only, idempotent on retry
 *      via the deterministic `clientMessageId` derived from the pair
 *      + intent;
 *   5. stamps the origin sidecar so the chat header can render the
 *      Socials Block button and future features can reason about
 *      "this conversation came from Dating/Friends/Business".
 *
 * The opener is attributed to the INITIATING party. It is NOT stored
 * as a system message — to the recipient it looks like the initiator's
 * first line, which matches the owner-sealed §5a "Chat first" doctrine.
 *
 * Owner workstream: project_nx_socials_connection_chat_workstream
 * Owner-sealed doctrine: project_nex_profile_social_architecture_2027-01-02 §5a
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { getOrCreateVisitor } from "@/lib/session/session";
import { getUser } from "@/lib/data/store";
import { allow } from "@/lib/ratelimit";
import { checkSameOrigin } from "@/lib/security/same-origin";
import {
  findOrCreateConversationTransactional,
  insertMessageTransactional,
} from "@/lib/chat/transactional";
import { pickOpener, type OpenerIntent } from "@/lib/socials/chatOpeners";
import { readIntentRow } from "@/lib/socials/preferences";
import {
  isBlockedBetween,
  writeOrigin,
  type SocialsIntent,
} from "@/lib/socials/connections";

const Body = z.object({
  userId: z.string().min(1),
  intent: z.enum(["dating", "friends", "business"]),
});

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: "forbidden_origin", reason: origin.reason },
      { status: 403 },
    );
  }
  if (!req.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return NextResponse.json({ error: "invalid_content_type" }, { status: 400 });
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
  if (!allow(`socials-connect:${me.id}`, 20, 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const { userId: targetId, intent } = parsed.data;
  if (targetId === me.id) {
    return NextResponse.json({ error: "self" }, { status: 403 });
  }

  const target = await getUser(targetId);
  if (!target) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  // Block check — either direction refuses the connect.
  const block = await isBlockedBetween(me.id, target.id);
  if (block) {
    return NextResponse.json({ error: "blocked" }, { status: 403 });
  }

  // Intent gate — the target must have this intent enabled. Visibility
  // is a discovery-surface concern; we don't refuse on visible=false
  // here because the caller may have found the profile via a direct
  // link. `enabled=false` is the hard "this user isn't on this
  // channel" signal.
  const targetRow = await readIntentRow(target.id, intent);
  if (!targetRow.enabled) {
    return NextResponse.json({ error: "intent_disabled" }, { status: 403 });
  }

  // Owner = recipient (target), visitor = initiator (me). Mirrors the
  // accept-flow convention used by `/api/chat/open` so the pair
  // direction is consistent across entry points.
  const opener = pickOpener(intent as OpenerIntent);
  const convo = await findOrCreateConversationTransactional(
    target.id,
    me.id,
    opener,
  );

  // Deterministic idempotency token: pair + intent. A second Connect
  // click (double tap, retry, double-render) collapses to the same
  // message via `insertMessageTransactional`'s clientMessageId path.
  const [pairA, pairB] = me.id < target.id ? [me.id, target.id] : [target.id, me.id];
  const clientMessageId = `socials-connect:${intent}:${pairA}:${pairB}`;

  await insertMessageTransactional(
    convo.id,
    me.id,
    opener,
    null,
    clientMessageId,
  );

  await writeOrigin(convo.id, {
    intent: intent as SocialsIntent,
    fromUserId: me.id,
    toUserId: target.id,
  });

  return NextResponse.json({
    conversationId: convo.id,
    seeded: true,
    openerPreview: opener,
  });
}
