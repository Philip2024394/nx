/**
 * NEX Chat transactional bridge.
 *
 * Status: server-only. Two functions, one purpose — give `/api/messages`
 * (and anywhere else that writes chat today) a single entrypoint that
 * routes to the Supabase RPCs when the canonical project is bound, and
 * falls back to the existing JSON store when it is not.
 *
 * This is NOT a "JSON fallback for new Hire/Work Order code" (which the
 * owner has forbidden). It is a bridge for the pre-existing Chat write
 * path, which has always been JSON-backed; this file gives us a single
 * flip point once migrations 0014/0017 are applied and the canonical
 * Supabase project is bound.
 *
 * RPCs:
 *   - find_or_create_conversation  (migrations/0017)
 *   - insert_message               (migrations/0017)
 *
 * Shape is strictly preserved — the route code upstream sees the same
 * Conversation / Message types regardless of path.
 */
import "server-only";
import { adminOrNull } from "@/lib/server/supabase-admin";
import {
  addMessage as jsonAddMessage,
  addReplyMessage as jsonAddReply,
  deleteMessageForEveryone as jsonDeleteMessage,
  findOrCreateConversation as jsonFindOrCreate,
  markConversationRead as jsonMarkRead,
  toggleMessageReaction as jsonToggleReaction,
  updateConversationStatus as jsonUpdateStatus,
} from "@/lib/data/store";
import type { Conversation, Message } from "@/lib/types";
import {
  callHqSendAsManaged,
  type SendAsOutcome,
  type SendAsSupabaseArgs,
} from "@/lib/hq/send-as/supabase";
import type { OperationState } from "@/lib/hq/send-as/operation";

type Path = "rpc" | "json";

export function chatPersistencePath(): Path {
  return adminOrNull() ? "rpc" : "json";
}

function rowToConversation(row: Record<string, unknown>): Conversation {
  return {
    id: String(row.id ?? ""),
    ownerUserId: String(row.owner_user_id ?? ""),
    visitorUserId: String(row.visitor_user_id ?? ""),
    status: (row.status as Conversation["status"]) ?? "pending",
    firstMessagePreview: String(row.first_message_preview ?? ""),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
    lastMessageAt: String(row.last_message_at ?? new Date().toISOString()),
  };
}

function rowToMessage(row: Record<string, unknown>): Message {
  return {
    id: String(row.id ?? ""),
    conversationId: String(row.conversation_id ?? ""),
    senderUserId: String(row.sender_user_id ?? ""),
    body: String(row.body ?? ""),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    readAt: null,
  };
}

/**
 * Transactional find-or-create conversation. When Supabase is bound, uses
 * the RPC with pair-level advisory lock; otherwise uses the in-process
 * JSON store exactly as before.
 */
export async function findOrCreateConversationTransactional(
  ownerUserId: string,
  visitorUserId: string,
  firstMessagePreview: string,
): Promise<Conversation> {
  const client = adminOrNull();
  if (!client) {
    return jsonFindOrCreate(ownerUserId, visitorUserId, firstMessagePreview);
  }

  const { data, error } = await client.rpc("find_or_create_conversation", {
    p_owner_user_id: ownerUserId,
    p_visitor_user_id: visitorUserId,
    p_first_message_preview: firstMessagePreview,
  });
  if (error) {
    // Graceful degradation: if the migration has not been applied yet
    // (Postgres SQLSTATE 42883 — undefined_function, surfaced by
    // PostgREST / Supabase as "Could not find the function ... in the
    // schema cache"), fall back to the in-process JSON store. Owner's
    // launch-day doctrine — Supabase binding is real but the chat
    // migrations are not yet applied; messaging must still work.
    const msg = String(error.message ?? "");
    const code = String((error as { code?: string }).code ?? "");
    const isUndefinedFn =
      code === "42883" ||
      code === "PGRST202" ||
      /Could not find the function|schema cache|undefined_function/i.test(msg);
    if (isUndefinedFn) {
      // eslint-disable-next-line no-console
      console.warn('[chat/transactional] find_or_create_conversation RPC missing — falling back to JSON store. Apply migrations 0017/0043.');
      return jsonFindOrCreate(ownerUserId, visitorUserId, firstMessagePreview);
    }
    throw new Error(`find_or_create_conversation_rpc_failed: ${error.message}`);
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object") {
    throw new Error("find_or_create_conversation_rpc_empty");
  }
  return rowToConversation(row as Record<string, unknown>);
}

/**
 * Transactional insert of a single chat message. Atomic insert +
 * conversations.last_message_at bump inside the RPC. When Supabase is not
 * bound, falls back to the current JSON path.
 */
export async function insertMessageTransactional(
  conversationId: string,
  senderUserId: string,
  body: string,
  replyToMessageId: string | null = null,
  clientMessageId: string | null = null,
): Promise<Message> {
  const client = adminOrNull();
  if (!client) {
    return jsonAddMessage(conversationId, senderUserId, body, clientMessageId);
  }

  const { data, error } = await client.rpc("insert_message", {
    p_conversation_id: conversationId,
    p_sender_user_id: senderUserId,
    p_body: body,
    p_reply_to_message_id: replyToMessageId,
  });
  if (error) {
    // Graceful degradation — see findOrCreateConversationTransactional
    // for the full rationale. Same SQLSTATE / schema-cache sentinel.
    const msg = String(error.message ?? "");
    const code = String((error as { code?: string }).code ?? "");
    const isUndefinedFn =
      code === "42883" ||
      code === "PGRST202" ||
      /Could not find the function|schema cache|undefined_function/i.test(msg);
    if (isUndefinedFn) {
      // eslint-disable-next-line no-console
      console.warn('[chat/transactional] insert_message RPC missing — falling back to JSON store. Apply migrations 0017/0043.');
      // Preserve the Phase B idempotency contract: a retry with the
      // same clientMessageId MUST collapse to the existing row even
      // when we take the undefined-RPC fallback. (Owner-authorised
      // Phase B 2026-12-28.) Without this pass-through, a bound-but-
      // unmigrated Supabase project degrades dedup to "silently off".
      return jsonAddMessage(conversationId, senderUserId, body, clientMessageId);
    }
    throw new Error(`insert_message_rpc_failed: ${error.message}`);
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object") {
    throw new Error("insert_message_rpc_empty");
  }
  return rowToMessage(row as Record<string, unknown>);
}

/**
 * Transactional reply-insert. RPC path uses insert_message with
 * p_reply_to_message_id (migrations/0017); JSON path uses
 * addReplyMessage, which additionally denormalises a reply preview
 * so the quote strip survives a future delete-for-everyone on the
 * parent. Returns null when the parent is missing or crosses
 * conversation boundaries.
 */
export async function addReplyMessageTransactional(
  conversationId: string,
  senderUserId: string,
  body: string,
  replyToMessageId: string,
): Promise<Message | null> {
  const client = adminOrNull();
  if (!client) {
    return jsonAddReply(conversationId, senderUserId, body, replyToMessageId);
  }
  const { data, error } = await client.rpc("insert_message", {
    p_conversation_id: conversationId,
    p_sender_user_id: senderUserId,
    p_body: body,
    p_reply_to_message_id: replyToMessageId,
  });
  if (error) {
    const msg = String(error.message ?? "");
    const code = String((error as { code?: string }).code ?? "");
    // Undefined-function sentinel — mirrors the branch in
    // findOrCreateConversationTransactional / insertMessageTransactional.
    // When Supabase is bound but migrations 0017/0043 are not applied,
    // the RPC is absent and we must degrade to the JSON store so the
    // reply path matches the sibling primitives' behaviour. Without
    // this, /api/messages/:id/reply 500s in dev even though the rest
    // of Chat keeps flowing. Owner directive 2027-01-02.
    const isUndefinedFn =
      code === "42883" ||
      code === "PGRST202" ||
      /Could not find the function|schema cache|undefined_function/i.test(msg);
    if (isUndefinedFn) {
      // eslint-disable-next-line no-console
      console.warn('[chat/transactional] insert_message RPC missing (reply path) — falling back to JSON store. Apply migrations 0017/0043.');
      return jsonAddReply(conversationId, senderUserId, body, replyToMessageId);
    }
    if (msg.startsWith("reply_target_not_found") || msg.startsWith("reply_wrong_conversation")) {
      return null;
    }
    throw new Error(`insert_message_rpc_failed: ${msg}`);
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object") return null;
  return rowToMessage(row as Record<string, unknown>);
}

/**
 * Transactional mark-read. RPC path calls mark_conversation_read
 * (migrations/0043), which stamps read_at inside a single statement
 * and returns the affected row count. JSON path mirrors the semantics
 * via the in-process store.
 */
export async function markConversationReadTransactional(
  conversationId: string,
  byUserId: string,
): Promise<number> {
  const client = adminOrNull();
  if (!client) {
    return jsonMarkRead(conversationId, byUserId);
  }
  const { data, error } = await client.rpc("mark_conversation_read", {
    p_conversation_id: conversationId,
    p_actor_user_id: byUserId,
    p_now: new Date().toISOString(),
  });
  if (error) {
    throw new Error(`mark_conversation_read_rpc_failed: ${error.message}`);
  }
  return typeof data === "number" ? data : Number(data ?? 0);
}

/**
 * Transactional conversation status update. RPC path calls
 * update_conversation_status (migrations/0043); JSON path uses the
 * in-process store. Returns null when the conversation is missing.
 */
export async function updateConversationStatusTransactional(
  conversationId: string,
  byUserId: string,
  status: Conversation["status"],
): Promise<Conversation | null> {
  const client = adminOrNull();
  if (!client) {
    return jsonUpdateStatus(conversationId, status);
  }
  const { data, error } = await client.rpc("update_conversation_status", {
    p_conversation_id: conversationId,
    p_actor_user_id: byUserId,
    p_status: status,
    p_now: new Date().toISOString(),
  });
  if (error) {
    // Participant / unknown status surfaces through the RPC error
    // message; the route decides HTTP status.
    throw new Error(`update_conversation_status_rpc_failed: ${error.message}`);
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object") return null;
  return rowToConversation(row as Record<string, unknown>);
}

/**
 * Transactional soft-delete for a single message. RPC path calls
 * soft_delete_message (migrations/0017) which enforces
 * sender-is-actor inside the function body and returns the updated
 * row; JSON path uses the in-process store's authorisation check.
 */
export async function softDeleteMessageTransactional(
  messageId: string,
  byUserId: string,
): Promise<{ ok: true; message: Message } | { ok: false; code: "not_found" | "forbidden" }> {
  const client = adminOrNull();
  if (!client) {
    return jsonDeleteMessage(messageId, byUserId);
  }
  const { data, error } = await client.rpc("soft_delete_message", {
    p_message_id: messageId,
    p_actor_user_id: byUserId,
  });
  if (error) {
    const msg = error.message ?? "";
    if (msg.startsWith("message_not_found")) return { ok: false, code: "not_found" };
    if (msg.startsWith("not_sender") || msg.startsWith("forbidden")) {
      return { ok: false, code: "forbidden" };
    }
    throw new Error(`soft_delete_message_rpc_failed: ${msg}`);
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object") return { ok: false, code: "not_found" };
  return { ok: true, message: rowToMessage(row as Record<string, unknown>) };
}

/**
 * Transactional reaction toggle. RPC path reads current state once to
 * decide add-vs-remove, then dispatches to add_message_reaction /
 * remove_message_reaction (migrations/0043); JSON path uses the
 * existing toggle in the in-process store.
 *
 * The read-then-write is intentional: the RPCs are idempotent for
 * add and no-op-safe for remove, but the UX contract is "same emoji
 * cancels the reaction", which requires the branch.
 */
export async function toggleMessageReactionTransactional(
  messageId: string,
  byUserId: string,
  emoji: string,
): Promise<Message | null> {
  const client = adminOrNull();
  if (!client) {
    return jsonToggleReaction(messageId, byUserId, emoji);
  }
  const { data: existing, error: readErr } = await client
    .from("message_reactions")
    .select("message_id")
    .eq("message_id", messageId)
    .eq("user_id", byUserId)
    .eq("emoji", emoji)
    .maybeSingle();
  if (readErr) {
    throw new Error(`reaction_read_failed: ${readErr.message}`);
  }
  if (existing) {
    const { error } = await client.rpc("remove_message_reaction", {
      p_message_id: messageId,
      p_actor_user_id: byUserId,
      p_emoji: emoji,
    });
    if (error) {
      throw new Error(`remove_message_reaction_rpc_failed: ${error.message}`);
    }
  } else {
    const { error } = await client.rpc("add_message_reaction", {
      p_message_id: messageId,
      p_actor_user_id: byUserId,
      p_emoji: emoji,
      p_now: new Date().toISOString(),
    });
    if (error) {
      throw new Error(`add_message_reaction_rpc_failed: ${error.message}`);
    }
  }
  // Return the fresh message row so the UI can rebuild its reaction
  // map without a second round trip.
  const { data: msg, error: msgErr } = await client
    .from("messages")
    .select("*")
    .eq("id", messageId)
    .maybeSingle();
  if (msgErr) {
    throw new Error(`message_read_failed: ${msgErr.message}`);
  }
  if (!msg) return null;
  return rowToMessage(msg as Record<string, unknown>);
}

/**
 * Transactional HQ send-as. RPC path calls hq_send_as_managed
 * (migrations/0042), which inside one transaction:
 *   1. idempotency-checks on operation_id + fingerprint,
 *   2. enforces the HQ-managed target invariant,
 *   3. inserts the message,
 *   4. bumps the conversation,
 *   5. writes the `message.send_as_completed_by_hq` audit event,
 *   6. moves the hq_operations row to state='succeeded'.
 *
 * The three-verb audit lifecycle (requested / completed / failed)
 * is composed BY THE ROUTE around this call — this wrapper only
 * runs the atomic middle step.
 *
 * JSON fallback persists the message via the existing store but
 * synthesises a successful OperationState so the route sees one
 * uniform result shape. In JSON mode there is no durable ledger row
 * on disk; the reconciliation surface therefore only works once the
 * canonical Supabase project is bound.
 */
export async function sendAsManagedTransactional(
  args: SendAsSupabaseArgs,
): Promise<SendAsOutcome> {
  const client = adminOrNull();
  if (!client) {
    const m = await jsonAddMessage(
      args.req.conversationId,
      args.req.senderUserId,
      args.req.body,
    );
    const now = new Date().toISOString();
    const state: OperationState = {
      operationId: args.req.operationId,
      actorNexId: args.actor.nexId,
      actorRoleAtTime: args.actor.role,
      elevationId: args.actor.elevationId,
      accountUserId: args.req.senderUserId,
      conversationId: args.req.conversationId,
      payloadFingerprint: args.payloadFingerprint,
      state: "succeeded",
      startedAt: now,
      completedAt: now,
      failedAt: null,
      failureReason: null,
      messageId: m.id,
      lastEventId: null,
    };
    return { ok: true, state };
  }
  return callHqSendAsManaged(args);
}
