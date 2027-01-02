/**
 * Socials preferences sidecar store.
 *
 * Owner directive 2027-01-02 (project_nx_socials_connection_chat_workstream):
 * the `/api/socials/connect` endpoint must read the target user's
 * per-intent enabled/visibility/meeting-preference flags SERVER-side to
 * decide whether a connection is permitted and which opener tone to
 * use. Until now those flags only lived in ProfileClient's localStorage
 * (`nex-profile-v1`), which is unreachable from the server.
 *
 * This sidecar mirrors the four `IntentState` rows per user to a small
 * JSON file on disk. It intentionally does NOT cover the cosmetic
 * profile/shop tabs — only the fields the server needs to make
 * connection decisions.
 *
 * Storage model:
 *   data/socials-preferences.json → { [userId]: SocialsPreferences }
 *
 * The file is loaded lazily on first read and written with a short
 * debounce so rapid edits from the Profile page don't thrash disk.
 *
 * SUPABASE NOTE: when the canonical Supabase project is wired for
 * user preferences, swap the file-backed helpers for a Supabase-backed
 * implementation with the same signatures — callers (API routes) only
 * depend on `readPreferences` / `writePreferences`.
 */

import { promises as fs } from "node:fs";
import path from "node:path";

export type IntentKey = "live" | "business" | "dating" | "friends";
export type MeetingPref = "public" | "online" | "either";
export type Availability = "open" | "ask_first" | "not_available";

export interface IntentRow {
  enabled: boolean;
  visible: boolean;
  activities: string[];
  meeting: MeetingPref;
  availability: Availability;
  /** Dating-only transient flag. */
  freeTonight?: boolean;
}

export interface SocialsPreferences {
  live: IntentRow;
  business: IntentRow;
  dating: IntentRow;
  friends: IntentRow;
  /** ms-since-epoch — updated on every write. */
  updatedAt: number;
}

export const DEFAULT_INTENT_ROW: IntentRow = {
  enabled: false,
  visible: true,
  activities: [],
  meeting: "public",
  availability: "open",
  freeTonight: false,
};

export function defaultPreferences(): SocialsPreferences {
  return {
    live: { ...DEFAULT_INTENT_ROW },
    business: { ...DEFAULT_INTENT_ROW },
    dating: { ...DEFAULT_INTENT_ROW },
    friends: { ...DEFAULT_INTENT_ROW },
    updatedAt: 0,
  };
}

const DATA_FILE = path.join(
  process.cwd(),
  "data",
  "socials-preferences.json",
);

type FileShape = Record<string, SocialsPreferences>;

let cache: FileShape | null = null;
let loadPromise: Promise<FileShape> | null = null;
let writeTimer: NodeJS.Timeout | null = null;
let dirty = false;

async function ensureLoaded(): Promise<FileShape> {
  if (cache) return cache;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const raw = await fs.readFile(DATA_FILE, "utf8");
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object") {
        cache = parsed as FileShape;
      } else {
        cache = {};
      }
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === "ENOENT") {
        cache = {};
      } else {
        // Corrupt file — start empty rather than crash the app.
        cache = {};
      }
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

/**
 * Coerce an arbitrary row into a safe IntentRow (used when reading
 * request bodies — tolerate missing keys, reject unexpected values).
 */
function sanitiseRow(input: unknown): IntentRow {
  const row: IntentRow = { ...DEFAULT_INTENT_ROW };
  if (!input || typeof input !== "object") return row;
  const r = input as Record<string, unknown>;
  if (typeof r.enabled === "boolean") row.enabled = r.enabled;
  if (typeof r.visible === "boolean") row.visible = r.visible;
  if (Array.isArray(r.activities)) {
    row.activities = r.activities
      .filter((a): a is string => typeof a === "string")
      .slice(0, 32)
      .map((a) => a.slice(0, 80));
  }
  if (r.meeting === "public" || r.meeting === "online" || r.meeting === "either") {
    row.meeting = r.meeting;
  }
  if (
    r.availability === "open" ||
    r.availability === "ask_first" ||
    r.availability === "not_available"
  ) {
    row.availability = r.availability;
  }
  if (typeof r.freeTonight === "boolean") row.freeTonight = r.freeTonight;
  return row;
}

export function sanitisePreferencesInput(input: unknown): Omit<SocialsPreferences, "updatedAt"> {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  return {
    live: sanitiseRow(src.live),
    business: sanitiseRow(src.business),
    dating: sanitiseRow(src.dating),
    friends: sanitiseRow(src.friends),
  };
}

export async function readPreferences(userId: string): Promise<SocialsPreferences> {
  const store = await ensureLoaded();
  const row = store[userId];
  if (!row) return defaultPreferences();
  // Fill in any missing intent keys with defaults (in case the schema
  // evolved after the row was written).
  return {
    live: { ...DEFAULT_INTENT_ROW, ...row.live },
    business: { ...DEFAULT_INTENT_ROW, ...row.business },
    dating: { ...DEFAULT_INTENT_ROW, ...row.dating },
    friends: { ...DEFAULT_INTENT_ROW, ...row.friends },
    updatedAt: row.updatedAt || 0,
  };
}

export async function writePreferences(
  userId: string,
  next: Omit<SocialsPreferences, "updatedAt">,
): Promise<SocialsPreferences> {
  const store = await ensureLoaded();
  const row: SocialsPreferences = {
    live: next.live,
    business: next.business,
    dating: next.dating,
    friends: next.friends,
    updatedAt: Date.now(),
  };
  store[userId] = row;
  schedulePersist();
  return row;
}

/**
 * Read a single intent row for a target user — the server-side
 * connect-flow uses this to gate connection attempts.
 */
export async function readIntentRow(
  userId: string,
  intent: IntentKey,
): Promise<IntentRow> {
  const prefs = await readPreferences(userId);
  return prefs[intent];
}

/** Test/dev-reset — dumps the in-memory cache and removes the file. */
export async function __unsafe_resetPreferences(): Promise<void> {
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
