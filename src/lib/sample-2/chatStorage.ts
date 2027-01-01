/**
 * Sample 2 — shared localStorage chat model.
 *
 * Powers the demo two-sided chat:
 *   • Customer side at /link-page/sample-2/chat
 *   • Owner side at   /link-page/sample-2/owner/*
 *
 * All state lives in the browser. No backend, no Supabase, no network
 * calls. Cross-tab sync is best-effort via the `storage` event; same-tab
 * updates fire a custom window event. This is demo behaviour only — real
 * cross-device messaging requires the future production messaging
 * system.
 */

export const SAMPLE2_CHAT_KEYS = {
  visitor: 'nex-sample-2-visitor-v1',
  contacts: 'nex-sample-2-contacts-v1',
  threads: 'nex-sample-2-threads-v1',
  unread: 'nex-sample-2-unread-v1',
} as const;

export const SAMPLE2_CHAT_CHANGE_EVENT = 'nex-sample-2-chat-change';

export type Sample2MessageAuthor = 'customer' | 'seller' | 'system';

export interface Sample2Visitor {
  id: string;
  name: string;
  country: string;
  contact: string;
  firstSeenAt: number;
  lastSeenAt: number;
}

export type Sample2ChatCta = 'install';

export type Sample2ChatMessageKind =
  | 'text'
  | 'product_card_v1'
  | 'payment_card_v1'
  | 'system';

/**
 * Denormalised reply preview — frozen at send time so the quote strip
 * survives if the target message is later soft-deleted-for-everyone.
 * Mirrors the production `Message.replyToPreview` shape (with `at`
 * kept as epoch ms to match the rest of sample-2's storage layer).
 */
export interface Sample2ChatReplyPreview {
  messageId: string;
  senderUserId: string;
  bodyPreview: string;
  at: number;
}

/**
 * Allowed reaction emoji for the sample-2 chat — mirrors the production
 * server-side allow-list so sample-2 visually behaves identically. Any
 * emoji outside this set is rejected by `toggleReaction`.
 */
export const SAMPLE2_REACTION_ALLOWLIST = [
  '👍',
  '❤️',
  '😂',
  '😮',
  '😢',
  '🙏',
] as const;

export type Sample2ReactionEmoji = (typeof SAMPLE2_REACTION_ALLOWLIST)[number];

/**
 * Production-parity message shape. The original minimal fields
 * (`id/author/text/at/cta`) remain so existing consumers keep working
 * unchanged. The additional optional fields mirror the real NX Message
 * record so the shared `<ChatBubble>` can render sample-2 messages with
 * full behaviour (reactions, replies, soft-delete, product cards, HQ
 * support badge, grouping-aware avatars, role-aware alignment).
 */
export interface Sample2ChatMessage {
  id: string;
  author: Sample2MessageAuthor;
  text: string;
  at: number;
  cta?: Sample2ChatCta;
  /**
   * Stable per-participant id. Required for ChatBubble to decide which
   * side the bubble aligns to (`senderUserId === viewerUserId`). If
   * absent, consumers must infer from `author` + contactId using
   * `resolveSenderUserId`.
   */
  senderUserId?: string;
  /**
   * Reactions bucket: `{ '👍': [userIdA, userIdB], '❤️': [userIdC] }`.
   * Same shape as production. Toggle semantics via `toggleReaction`.
   */
  reactions?: Record<string, string[]>;
  /** Denormalised reply preview — see {@link Sample2ChatReplyPreview}. */
  replyToPreview?: Sample2ChatReplyPreview;
  /**
   * Soft-delete-for-everyone timestamp. When set, the body is replaced
   * with a tombstone on render for ALL participants.
   */
  deletedForEveryoneAt?: number;
  /**
   * User ids that have hidden this message locally (device-local
   * "delete for me" — never surfaced to other participants).
   */
  hiddenForUsers?: string[];
  /** Read timestamp — flips the "Sent" → "Read" delivery label. */
  readAt?: number;
  /** Message kind discriminator. Absent is treated as `'text'`. */
  kind?: Sample2ChatMessageKind;
  /**
   * When true, renders the "NEX Support" badge next to the sender name
   * (sample-2 demo of the HQ-send-as affordance; never impersonates).
   */
  sentByHq?: boolean;
  /**
   * Idempotency token. When present, `appendMessage` dedups retries by
   * returning the previously-stored message instead of appending twice.
   */
  clientMessageId?: string;
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readJson<T>(key: string, fallback: T): T {
  if (!isBrowser()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return (parsed as T) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    emitChange();
  } catch {
    /* quota / privacy mode */
  }
}

function emitChange(): void {
  if (!isBrowser()) return;
  try {
    window.dispatchEvent(new CustomEvent(SAMPLE2_CHAT_CHANGE_EVENT));
  } catch {
    /* ignore */
  }
}

export function subscribeChatChanges(fn: () => void): () => void {
  if (!isBrowser()) return () => {};
  const onLocal = () => fn();
  const onStorage = (e: StorageEvent) => {
    if (!e.key) return;
    const keys: readonly string[] = Object.values(SAMPLE2_CHAT_KEYS);
    if (keys.includes(e.key)) fn();
  };
  window.addEventListener(SAMPLE2_CHAT_CHANGE_EVENT, onLocal);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SAMPLE2_CHAT_CHANGE_EVENT, onLocal);
    window.removeEventListener('storage', onStorage);
  };
}

function isVisitor(v: unknown): v is Sample2Visitor {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.name === 'string' &&
    typeof r.country === 'string' &&
    typeof r.contact === 'string' &&
    typeof r.firstSeenAt === 'number' &&
    typeof r.lastSeenAt === 'number'
  );
}

/* ─── Visitor (current browser identity) ───────────────────────── */

export function loadVisitor(): Sample2Visitor | null {
  const v = readJson<Sample2Visitor | null>(SAMPLE2_CHAT_KEYS.visitor, null);
  return isVisitor(v) ? v : null;
}

export function saveVisitor(v: Sample2Visitor): void {
  writeJson(SAMPLE2_CHAT_KEYS.visitor, v);
  upsertContact(v);
}

/* ─── Contacts (owner's address book) ──────────────────────────── */

export function loadContacts(): Sample2Visitor[] {
  const map = readJson<Record<string, Sample2Visitor>>(
    SAMPLE2_CHAT_KEYS.contacts,
    {},
  );
  return Object.values(map)
    .filter(isVisitor)
    .sort((a, b) => b.lastSeenAt - a.lastSeenAt);
}

export function getContact(id: string): Sample2Visitor | null {
  const map = readJson<Record<string, Sample2Visitor>>(
    SAMPLE2_CHAT_KEYS.contacts,
    {},
  );
  const found = map[id];
  return isVisitor(found) ? found : null;
}

export function upsertContact(v: Sample2Visitor): void {
  const map = readJson<Record<string, Sample2Visitor>>(
    SAMPLE2_CHAT_KEYS.contacts,
    {},
  );
  const existing = map[v.id];
  if (existing && isVisitor(existing)) {
    map[v.id] = {
      ...existing,
      name: v.name,
      country: v.country,
      contact: v.contact,
      lastSeenAt: Date.now(),
    };
  } else {
    map[v.id] = { ...v, lastSeenAt: Date.now() };
  }
  writeJson(SAMPLE2_CHAT_KEYS.contacts, map);
}

export function touchContact(id: string): void {
  const map = readJson<Record<string, Sample2Visitor>>(
    SAMPLE2_CHAT_KEYS.contacts,
    {},
  );
  const existing = map[id];
  if (!existing || !isVisitor(existing)) return;
  map[id] = { ...existing, lastSeenAt: Date.now() };
  writeJson(SAMPLE2_CHAT_KEYS.contacts, map);
}

/* ─── Threads ──────────────────────────────────────────────────── */

function isMessage(m: unknown): m is Sample2ChatMessage {
  if (!m || typeof m !== 'object') return false;
  const r = m as Record<string, unknown>;
  const authorOk =
    r.author === 'customer' || r.author === 'seller' || r.author === 'system';
  const ctaOk = r.cta === undefined || r.cta === 'install';
  // Only the original minimal fields are required. The production-
  // parity additions (`senderUserId`, `reactions`, `replyToPreview`,
  // `deletedForEveryoneAt`, `hiddenForUsers`, `readAt`, `kind`,
  // `sentByHq`, `clientMessageId`) are all optional so legacy rows
  // written before Phase 1 still validate.
  return (
    typeof r.id === 'string' &&
    typeof r.text === 'string' &&
    typeof r.at === 'number' &&
    authorOk &&
    ctaOk
  );
}

export function loadThread(contactId: string): Sample2ChatMessage[] {
  const all = readJson<Record<string, Sample2ChatMessage[]>>(
    SAMPLE2_CHAT_KEYS.threads,
    {},
  );
  const list = all[contactId];
  return Array.isArray(list) ? list.filter(isMessage) : [];
}

export function loadAllThreads(): Record<string, Sample2ChatMessage[]> {
  const all = readJson<Record<string, Sample2ChatMessage[]>>(
    SAMPLE2_CHAT_KEYS.threads,
    {},
  );
  const clean: Record<string, Sample2ChatMessage[]> = {};
  for (const [k, v] of Object.entries(all)) {
    if (Array.isArray(v)) clean[k] = v.filter(isMessage);
  }
  return clean;
}

export function appendMessage(
  contactId: string,
  m: Sample2ChatMessage,
): Sample2ChatMessage {
  const all = readJson<Record<string, Sample2ChatMessage[]>>(
    SAMPLE2_CHAT_KEYS.threads,
    {},
  );
  const existing = Array.isArray(all[contactId])
    ? (all[contactId] as Sample2ChatMessage[])
    : [];
  // Idempotency: if the incoming message carries a clientMessageId that
  // matches a prior row in this thread, return the existing row
  // unchanged instead of appending a duplicate. Mirrors the production
  // server's dedup behaviour on `/api/messages`.
  if (m.clientMessageId) {
    const prior = existing.find((x) => x.clientMessageId === m.clientMessageId);
    if (prior) return prior;
  }
  all[contactId] = [...existing, m];
  writeJson(SAMPLE2_CHAT_KEYS.threads, all);
  touchContact(contactId);
  return m;
}

export function clearThread(contactId: string): void {
  const all = readJson<Record<string, Sample2ChatMessage[]>>(
    SAMPLE2_CHAT_KEYS.threads,
    {},
  );
  delete all[contactId];
  writeJson(SAMPLE2_CHAT_KEYS.threads, all);
}

/* ─── Unread (owner-side only) ─────────────────────────────────── */

export function loadUnread(): Record<string, number> {
  const map = readJson<Record<string, number>>(
    SAMPLE2_CHAT_KEYS.unread,
    {},
  );
  const clean: Record<string, number> = {};
  for (const [k, v] of Object.entries(map)) {
    if (typeof v === 'number' && v > 0) clean[k] = Math.floor(v);
  }
  return clean;
}

export function incrementUnread(contactId: string, delta = 1): void {
  const map = loadUnread();
  map[contactId] = (map[contactId] ?? 0) + delta;
  writeJson(SAMPLE2_CHAT_KEYS.unread, map);
}

export function clearUnread(contactId: string): void {
  const map = loadUnread();
  if (!(contactId in map)) return;
  delete map[contactId];
  writeJson(SAMPLE2_CHAT_KEYS.unread, map);
}

export function totalUnread(): number {
  const map = loadUnread();
  return Object.values(map).reduce((a, b) => a + (b ?? 0), 0);
}

/* ─── Helpers ──────────────────────────────────────────────────── */

export function generateId(prefix = 'c'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const t = Date.now().toString(36);
  return `${prefix}_${rand}_${t}`;
}

export function formatShortTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatRelative(ts: number, now: number = Date.now()): string {
  const diff = Math.max(0, now - ts);
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const d = Math.floor(hr / 24);
  if (d < 7) return `${d}d ago`;
  const date = new Date(ts);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${mm}-${dd}`;
}

export interface Sample2IntroOrderLine {
  qty: number;
  name: string;
  lineMinor: number;
}

export interface Sample2IntroContext {
  message?: string;
  interestedNames?: readonly string[];
  order?: {
    lines: readonly Sample2IntroOrderLine[];
    subtotalMinor: number;
    formatPrice: (minor: number) => string;
  };
}

export function buildIntroMessageText(
  v: Sample2Visitor,
  ctx: Sample2IntroContext = {},
): string {
  const parts: string[] = [];
  parts.push(`Hi — I'm ${v.name} (${v.country}).`);
  parts.push(`Contact: ${v.contact}`);

  if (ctx.order && ctx.order.lines.length > 0) {
    parts.push('');
    parts.push('I would like to order:');
    for (const l of ctx.order.lines) {
      parts.push(
        `• ${l.qty} × ${l.name} — ${ctx.order.formatPrice(l.lineMinor)}`,
      );
    }
    parts.push(`Subtotal: ${ctx.order.formatPrice(ctx.order.subtotalMinor)}`);
  } else if (ctx.interestedNames && ctx.interestedNames.length > 0) {
    parts.push('');
    parts.push('I’m interested in:');
    for (const name of ctx.interestedNames) {
      parts.push(`• ${name}`);
    }
  }

  if (ctx.message && ctx.message.trim().length > 0) {
    parts.push('');
    parts.push(ctx.message.trim());
  } else if (!ctx.order && (!ctx.interestedNames || ctx.interestedNames.length === 0)) {
    parts.push('');
    parts.push("I'd like to chat about the Scaffolders Tool Belts.");
  }

  return parts.join('\n');
}

/* ─── Production-parity mutations ──────────────────────────────── *
 *
 * These functions mirror the server-side semantics of the real NX
 * chat routes (`/api/messages/[id]/react`, `/api/messages/[id]/reply`,
 * `DELETE /api/messages/[id]`, local delete-for-me) but operate purely
 * on the sample-2 localStorage model. Every mutation operates on a
 * single message within a contact's thread; nothing touches the real
 * backend, and nothing leaves the current browser.
 */

/** Stable id used by sample-2 to identify the owner demo participant. */
export const SAMPLE2_OWNER_USER_ID = 'sample2-owner';

/**
 * Resolve the senderUserId for a message. New messages written by the
 * Phase-1 sample-2 code set this explicitly; legacy rows do not, so we
 * derive it from `author` + `contactId` (the visitor's id).
 */
export function resolveSenderUserId(
  m: Sample2ChatMessage,
  contactId: string,
): string {
  if (m.senderUserId) return m.senderUserId;
  if (m.author === 'seller' || m.author === 'system') {
    return SAMPLE2_OWNER_USER_ID;
  }
  return contactId;
}

function updateMessageInThread(
  contactId: string,
  messageId: string,
  mutate: (m: Sample2ChatMessage) => Sample2ChatMessage,
): Sample2ChatMessage | null {
  const all = readJson<Record<string, Sample2ChatMessage[]>>(
    SAMPLE2_CHAT_KEYS.threads,
    {},
  );
  const list = Array.isArray(all[contactId])
    ? (all[contactId] as Sample2ChatMessage[])
    : [];
  const idx = list.findIndex((x) => x.id === messageId);
  if (idx === -1) return null;
  const prior = list[idx];
  if (!prior) return null;
  const updated = mutate(prior);
  const next = list.slice();
  next[idx] = updated;
  all[contactId] = next;
  writeJson(SAMPLE2_CHAT_KEYS.threads, all);
  return updated;
}

/**
 * Toggle a reaction. Rejects any emoji outside the production allow-
 * list. If the viewer already reacted with this emoji it is removed;
 * otherwise it is added. Empty buckets are pruned so
 * `Object.keys(reactions).length === 0` cleanly collapses the chip
 * row (matches ReactionRow's render contract).
 */
export function toggleReaction(
  contactId: string,
  messageId: string,
  viewerUserId: string,
  emoji: string,
): Sample2ChatMessage | null {
  const allowed = (SAMPLE2_REACTION_ALLOWLIST as readonly string[]).includes(emoji);
  if (!allowed) return null;
  return updateMessageInThread(contactId, messageId, (prior) => {
    const current = { ...(prior.reactions ?? {}) } as Record<string, string[]>;
    const ids = (current[emoji] ?? []).slice();
    const i = ids.indexOf(viewerUserId);
    if (i === -1) ids.push(viewerUserId);
    else ids.splice(i, 1);
    if (ids.length === 0) delete current[emoji];
    else current[emoji] = ids;
    return { ...prior, reactions: current };
  });
}

/**
 * Append a reply message. Snapshots the target's author and body (first
 * 140 chars) into `replyToPreview` so the quote strip survives if the
 * target is later soft-deleted-for-everyone.
 */
export function replyToMessage(
  contactId: string,
  parentMessageId: string,
  newMessage: Sample2ChatMessage,
): Sample2ChatMessage | null {
  const thread = loadThread(contactId);
  const parent = thread.find((x) => x.id === parentMessageId);
  if (!parent) return null;
  const preview: Sample2ChatReplyPreview = {
    messageId: parent.id,
    senderUserId: resolveSenderUserId(parent, contactId),
    bodyPreview: parent.text.slice(0, 140),
    at: parent.at,
  };
  const enriched: Sample2ChatMessage = {
    ...newMessage,
    replyToPreview: preview,
  };
  return appendMessage(contactId, enriched);
}

/**
 * Soft-delete-for-everyone. Only the message's sender may invoke this
 * (same guard as the production `DELETE /api/messages/[id]` route).
 * Sets `deletedForEveryoneAt` on the row; body is left intact for
 * audit but is replaced by a tombstone at render time.
 */
export function softDeleteForEveryone(
  contactId: string,
  messageId: string,
  viewerUserId: string,
): Sample2ChatMessage | null {
  return updateMessageInThread(contactId, messageId, (prior) => {
    if (prior.deletedForEveryoneAt) return prior;
    const sender = resolveSenderUserId(prior, contactId);
    if (sender !== viewerUserId) return prior;
    return { ...prior, deletedForEveryoneAt: Date.now() };
  });
}

/**
 * Device-local hide. Adds `viewerUserId` to `hiddenForUsers`; at render
 * time the message is filtered out of the feed for that viewer only.
 * Never leaves the browser.
 */
export function hideForMe(
  contactId: string,
  messageId: string,
  viewerUserId: string,
): Sample2ChatMessage | null {
  return updateMessageInThread(contactId, messageId, (prior) => {
    const current = Array.isArray(prior.hiddenForUsers)
      ? prior.hiddenForUsers.slice()
      : [];
    if (current.includes(viewerUserId)) return prior;
    current.push(viewerUserId);
    return { ...prior, hiddenForUsers: current };
  });
}

/**
 * Mark every message in a thread authored by someone other than the
 * viewer as read. Flips the sender's delivery label from "Sent" to
 * "Read" on the opposite side. Mirrors the production
 * `POST /api/conversations/[id]/read` endpoint.
 */
export function markThreadRead(
  contactId: string,
  viewerUserId: string,
): void {
  const all = readJson<Record<string, Sample2ChatMessage[]>>(
    SAMPLE2_CHAT_KEYS.threads,
    {},
  );
  const list = Array.isArray(all[contactId])
    ? (all[contactId] as Sample2ChatMessage[])
    : [];
  let changed = false;
  const now = Date.now();
  const next = list.map((m) => {
    const sender = resolveSenderUserId(m, contactId);
    if (sender === viewerUserId) return m;
    if (m.readAt) return m;
    changed = true;
    return { ...m, readAt: now };
  });
  if (!changed) return;
  all[contactId] = next;
  writeJson(SAMPLE2_CHAT_KEYS.threads, all);
}

/**
 * Filter a thread to the messages visible to a given viewer. Removes
 * messages that the viewer has locally hidden via `hideForMe`.
 */
export function visibleThreadFor(
  thread: readonly Sample2ChatMessage[],
  viewerUserId: string,
): Sample2ChatMessage[] {
  return thread.filter(
    (m) => !(Array.isArray(m.hiddenForUsers) && m.hiddenForUsers.includes(viewerUserId)),
  );
}

/**
 * Compute `isFirstOfGroup` / `isLastOfGroup` for consecutive messages
 * authored by the same sender. The grouping heuristic matches the
 * production rendering contract used by `ChatBubble`: avatars and
 * sender names render only on the first bubble of each contiguous
 * sender group; the "Sent"/"Read" delivery label renders only on the
 * last of a mine-side group.
 */
export function computeGroupingFlags(
  thread: readonly Sample2ChatMessage[],
  contactId: string,
): { isFirstOfGroup: boolean; isLastOfGroup: boolean }[] {
  return thread.map((m, i) => {
    const sender = resolveSenderUserId(m, contactId);
    const prev = thread[i - 1];
    const next = thread[i + 1];
    const prevSender = prev ? resolveSenderUserId(prev, contactId) : null;
    const nextSender = next ? resolveSenderUserId(next, contactId) : null;
    return {
      isFirstOfGroup: prevSender !== sender,
      isLastOfGroup: nextSender !== sender,
    };
  });
}

/**
 * Adapt a `Sample2ChatMessage` to the production `Message` shape so it
 * can be rendered by the shared `<ChatBubble>` without the component
 * knowing anything about sample-2. The adapter preserves every field
 * that ChatBubble (and its children ReactionRow / ReplyPreview /
 * MessageActions / ProductCardMessage) actually reads. Fields the
 * sample-2 demo does not model (payment card payload, cardExpiresAt,
 * paymentAccountId, replyToStatusId) are left undefined; ChatBubble
 * does not read them.
 */
export interface Sample2ProductionMessageShape {
  id: string;
  conversationId: string;
  senderUserId: string;
  body: string;
  createdAt: string;
  readAt?: string | null;
  kind?: 'text' | 'hire_enquiry_opener' | 'work_order_opener' | 'payment_card_v1';
  clientMessageId?: string | null;
  replyToPreview?: {
    senderUserId: string;
    bodyPreview: string;
    createdAt: string;
  } | null;
  reactions?: Record<string, string[]>;
  deletedForEveryoneAt?: string | null;
  sentByHq?: boolean;
}

export function toProductionMessage(
  m: Sample2ChatMessage,
  contactId: string,
): Sample2ProductionMessageShape {
  const senderUserId = resolveSenderUserId(m, contactId);
  // Only the four production kinds are exposed on the output shape;
  // sample-2's `'product_card_v1' | 'system'` are intentionally not
  // propagated because the production ChatBubble treats the product
  // card by sniffing the body prefix (`[PRODUCT_CARD]{…}`) rather
  // than by `kind`, and a `'system'` kind has no counterpart there.
  const kind: Sample2ProductionMessageShape['kind'] =
    m.kind === 'payment_card_v1' ? 'payment_card_v1' : undefined;
  return {
    id: m.id,
    conversationId: contactId,
    senderUserId,
    body: m.text,
    createdAt: new Date(m.at).toISOString(),
    readAt: m.readAt ? new Date(m.readAt).toISOString() : null,
    kind,
    clientMessageId: m.clientMessageId ?? null,
    replyToPreview: m.replyToPreview
      ? {
          senderUserId: m.replyToPreview.senderUserId,
          bodyPreview: m.replyToPreview.bodyPreview,
          createdAt: new Date(m.replyToPreview.at).toISOString(),
        }
      : null,
    reactions: m.reactions,
    deletedForEveryoneAt: m.deletedForEveryoneAt
      ? new Date(m.deletedForEveryoneAt).toISOString()
      : null,
    sentByHq: m.sentByHq,
  };
}
