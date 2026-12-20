/**
 * NEX Daily Thought™ — per-viewer state store.
 *
 * In-memory for dev; mirrors the pattern used by `statusViews` in the
 * main data store but kept SEPARATE so that:
 *
 *   - This feature can be reviewed and rolled back without touching
 *     the primary store file (1900+ lines, heavily audited).
 *   - A future Supabase migration can bind only this module to a new
 *     `daily_thought_views` table without reshaping the Status schema.
 *
 * Retention policy: viewed/reaction state is pruned when the viewer
 * accesses a different date — only "today" is interesting from the
 * product perspective ("the next Daily Thought becomes available the
 * following day"), so there is no reason to grow the map indefinitely
 * in dev. Yesterday's reactions are not surfaced in the UI and are
 * dropped the first time a viewer fetches a new day.
 *
 * Thread-safety note: the dev server is single-process and these
 * functions are synchronous, so no locking is required. The functions
 * are intentionally NOT async even though the eventual Supabase
 * replacement will be — callers already `await` them so the signature
 * can change painlessly.
 */

export type DailyThoughtReaction = 'heart' | 'smile';

export const DAILY_THOUGHT_REACTIONS: readonly DailyThoughtReaction[] = [
  'heart',
  'smile',
] as const;

export function isDailyThoughtReaction(x: unknown): x is DailyThoughtReaction {
  return x === 'heart' || x === 'smile';
}

/**
 * One row per viewer. We track the date alongside the state so that a
 * fresh day transparently resets viewed + reactions without the caller
 * having to manage a prune cron.
 */
type ViewerRow = {
  /** ISO date the state was captured for. */
  isoDate: string;
  /** ID of the thought that was shown — belt and braces: if the
   *  catalog ever reshuffles across a deploy, a stale reaction keyed
   *  by a now-different (date, thoughtId) pair is dropped. */
  thoughtId: string;
  /** First time this viewer loaded today's thought. */
  firstSeenAt: string;
  /** Set to true the first time the viewer opens the dedicated viewer
   *  (as opposed to just loading the strip). Determines whether the
   *  card shows "unread" or "subtle viewed" styling. */
  opened: boolean;
  /** Active reactions. A Set so toggle is O(1); serialised to an array
   *  at the API boundary. */
  reactions: Set<DailyThoughtReaction>;
};

// Keyed by viewer user id.
const viewerState: Map<string, ViewerRow> = new Map();

/**
 * Lazily initialise today's row for a viewer. If the stored row belongs
 * to a previous date (or a different thought), discard it and start
 * fresh — this is what makes "a new thought every day" automatic.
 */
function ensureRow(
  viewerId: string,
  isoDate: string,
  thoughtId: string,
  now: Date,
): ViewerRow {
  const existing = viewerState.get(viewerId);
  if (existing && existing.isoDate === isoDate && existing.thoughtId === thoughtId) {
    return existing;
  }
  const fresh: ViewerRow = {
    isoDate,
    thoughtId,
    firstSeenAt: now.toISOString(),
    opened: false,
    reactions: new Set(),
  };
  viewerState.set(viewerId, fresh);
  return fresh;
}

export type DailyThoughtViewerState = {
  /** Whether the viewer has tapped the card to open the full viewer
   *  today. "Load the strip" does NOT flip this — only the explicit
   *  mark-opened action does. */
  opened: boolean;
  /** Reactions the viewer has currently applied to today's thought. */
  reactions: DailyThoughtReaction[];
  /** First time the viewer requested today's thought. ISO timestamp. */
  firstSeenAt: string;
};

export function getViewerState(
  viewerId: string,
  isoDate: string,
  thoughtId: string,
  now: Date = new Date(),
): DailyThoughtViewerState {
  const row = ensureRow(viewerId, isoDate, thoughtId, now);
  return {
    opened: row.opened,
    reactions: Array.from(row.reactions),
    firstSeenAt: row.firstSeenAt,
  };
}

/**
 * Mark today's thought as opened by this viewer. Idempotent — second
 * and subsequent calls are no-ops on `opened` (they still refresh
 * firstSeenAt? NO — firstSeenAt is immutable once set).
 */
export function markOpened(
  viewerId: string,
  isoDate: string,
  thoughtId: string,
  now: Date = new Date(),
): DailyThoughtViewerState {
  const row = ensureRow(viewerId, isoDate, thoughtId, now);
  row.opened = true;
  return {
    opened: row.opened,
    reactions: Array.from(row.reactions),
    firstSeenAt: row.firstSeenAt,
  };
}

/**
 * Toggle a reaction on today's thought. Returns the new reaction set.
 * Idempotent in the sense that calling it twice with the same reaction
 * returns to the pre-call state (set, then unset).
 */
export function toggleReaction(
  viewerId: string,
  isoDate: string,
  thoughtId: string,
  reaction: DailyThoughtReaction,
  now: Date = new Date(),
): DailyThoughtViewerState {
  const row = ensureRow(viewerId, isoDate, thoughtId, now);
  if (row.reactions.has(reaction)) {
    row.reactions.delete(reaction);
  } else {
    row.reactions.add(reaction);
  }
  return {
    opened: row.opened,
    reactions: Array.from(row.reactions),
    firstSeenAt: row.firstSeenAt,
  };
}

/**
 * Test-only: wipe the in-memory map. Not exported for production use;
 * no route or UI component should call this.
 */
export function __resetForTests(): void {
  viewerState.clear();
}
