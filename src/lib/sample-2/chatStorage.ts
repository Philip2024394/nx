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

export interface Sample2ChatMessage {
  id: string;
  author: Sample2MessageAuthor;
  text: string;
  at: number;
  cta?: Sample2ChatCta;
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
): void {
  const all = readJson<Record<string, Sample2ChatMessage[]>>(
    SAMPLE2_CHAT_KEYS.threads,
    {},
  );
  const existing = Array.isArray(all[contactId])
    ? (all[contactId] as Sample2ChatMessage[])
    : [];
  all[contactId] = [...existing, m];
  writeJson(SAMPLE2_CHAT_KEYS.threads, all);
  touchContact(contactId);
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
