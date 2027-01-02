/**
 * Socials connections sidecar.
 *
 * Two small on-disk tables supporting the
 * project_nx_socials_connection_chat_workstream (owner-sealed 2027-01-02):
 *
 *   1. origin sidecar — maps a conversationId to the Socials-connect
 *      context that created it. The chat header reads this to decide
 *      whether to render the SocialsBlockButton.
 *
 *         { [conversationId]: { origin: 'socials', intent, fromUserId,
 *                               toUserId, createdAt } }
 *
 *   2. block store — bidirectional user pairs that are mutually
 *      blocked from re-connecting via Socials and from exchanging
 *      new messages via first-contact.
 *
 *         { pairs: [{ a, b, by, at }] }
 *
 * Both tables live in a single `data/socials-connections.json` file
 * to keep disk traffic low. Writes are debounced so rapid edits (e.g.
 * a block + purge in the same tick) coalesce into a single fsync.
 *
 * SUPABASE NOTE: when the canonical Supabase project is wired for
 * Socials, swap the file-backed helpers for Supabase-backed ones with
 * the same signatures.
 */

import { promises as fs } from "node:fs";
import path from "node:path";

export type SocialsIntent = "dating" | "friends" | "business";

export interface OriginRecord {
  origin: "socials";
  intent: SocialsIntent;
  fromUserId: string;
  toUserId: string;
  createdAt: number;
}

export interface BlockRecord {
  /** Sorted pair — a < b lexicographically so lookups are O(1). */
  a: string;
  b: string;
  /** The user who initiated the block. */
  by: string;
  at: number;
}

interface FileShape {
  origins: Record<string, OriginRecord>;
  blocks: BlockRecord[];
}

const DATA_FILE = path.join(
  process.cwd(),
  "data",
  "socials-connections.json",
);

let cache: FileShape | null = null;
let loadPromise: Promise<FileShape> | null = null;
let writeTimer: NodeJS.Timeout | null = null;
let dirty = false;

function emptyShape(): FileShape {
  return { origins: {}, blocks: [] };
}

async function ensureLoaded(): Promise<FileShape> {
  if (cache) return cache;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const raw = await fs.readFile(DATA_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<FileShape>;
      cache = {
        origins:
          parsed && typeof parsed.origins === "object" && parsed.origins
            ? (parsed.origins as Record<string, OriginRecord>)
            : {},
        blocks: Array.isArray(parsed?.blocks) ? (parsed.blocks as BlockRecord[]) : [],
      };
    } catch {
      cache = emptyShape();
    }
    return cache;
  })();
  return loadPromise;
}

async function persistNow(): Promise<void> {
  if (!cache) return;
  const snapshot = JSON.stringify(cache, null, 2);
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  await fs.writeFile(DATA_FILE, snapshot, "utf8");
  dirty = false;
}

function schedulePersist(): void {
  dirty = true;
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    if (dirty) void persistNow();
  }, 50);
}

function pairKey(x: string, y: string): { a: string; b: string } {
  return x < y ? { a: x, b: y } : { a: y, b: x };
}

// ── Origin sidecar ────────────────────────────────────────────────────

export async function writeOrigin(
  conversationId: string,
  record: Omit<OriginRecord, "origin" | "createdAt"> & { createdAt?: number },
): Promise<OriginRecord> {
  const store = await ensureLoaded();
  const row: OriginRecord = {
    origin: "socials",
    intent: record.intent,
    fromUserId: record.fromUserId,
    toUserId: record.toUserId,
    createdAt: record.createdAt ?? Date.now(),
  };
  // Idempotent: if an origin already exists for this convo, keep the
  // original creation timestamp + intent. Connect retries MUST NOT
  // overwrite the intent (the first successful connect wins).
  if (!store.origins[conversationId]) {
    store.origins[conversationId] = row;
    schedulePersist();
  }
  return store.origins[conversationId];
}

export async function readOrigin(
  conversationId: string,
): Promise<OriginRecord | null> {
  const store = await ensureLoaded();
  return store.origins[conversationId] ?? null;
}

export async function deleteOrigin(conversationId: string): Promise<void> {
  const store = await ensureLoaded();
  if (store.origins[conversationId]) {
    delete store.origins[conversationId];
    schedulePersist();
  }
}

// ── Block store ───────────────────────────────────────────────────────

export async function isBlockedBetween(
  x: string,
  y: string,
): Promise<BlockRecord | null> {
  const { a, b } = pairKey(x, y);
  const store = await ensureLoaded();
  return store.blocks.find((p) => p.a === a && p.b === b) ?? null;
}

export async function addBlock(by: string, other: string): Promise<BlockRecord> {
  const { a, b } = pairKey(by, other);
  const store = await ensureLoaded();
  const existing = store.blocks.find((p) => p.a === a && p.b === b);
  if (existing) return existing;
  const row: BlockRecord = { a, b, by, at: Date.now() };
  store.blocks.push(row);
  schedulePersist();
  return row;
}

export async function removeBlock(x: string, y: string): Promise<boolean> {
  const { a, b } = pairKey(x, y);
  const store = await ensureLoaded();
  const before = store.blocks.length;
  store.blocks = store.blocks.filter((p) => !(p.a === a && p.b === b));
  const changed = store.blocks.length !== before;
  if (changed) schedulePersist();
  return changed;
}

export async function listBlocksForUser(userId: string): Promise<BlockRecord[]> {
  const store = await ensureLoaded();
  return store.blocks.filter((p) => p.a === userId || p.b === userId);
}

// ── Test/dev reset ────────────────────────────────────────────────────

export async function __unsafe_resetConnections(): Promise<void> {
  cache = null;
  loadPromise = null;
  if (writeTimer) {
    clearTimeout(writeTimer);
    writeTimer = null;
  }
  dirty = false;
  try {
    await fs.unlink(DATA_FILE);
  } catch {
    /* ignore */
  }
}
