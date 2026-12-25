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
  findOrCreateConversation as jsonFindOrCreate,
} from "@/lib/data/store";
import type { Conversation, Message } from "@/lib/types";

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
): Promise<Message> {
  const client = adminOrNull();
  if (!client) {
    return jsonAddMessage(conversationId, senderUserId, body);
  }

  const { data, error } = await client.rpc("insert_message", {
    p_conversation_id: conversationId,
    p_sender_user_id: senderUserId,
    p_body: body,
    p_reply_to_message_id: replyToMessageId,
  });
  if (error) {
    throw new Error(`insert_message_rpc_failed: ${error.message}`);
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object") {
    throw new Error("insert_message_rpc_empty");
  }
  return rowToMessage(row as Record<string, unknown>);
}
