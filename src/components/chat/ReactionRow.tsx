'use client';

/**
 * ReactionRow — inline reaction chip strip rendered under a message.
 *
 * Takes the raw `reactions` map (emoji → userIds) off a Message record
 * and the current viewer's userId, and renders one chip per emoji with
 * its count. A chip is highlighted when the viewer is in that emoji's
 * user list, matching WhatsApp/iMessage. Clicking a chip toggles the
 * viewer's reaction via the provided callback.
 *
 * Returns null when there are no reactions so the parent doesn't have
 * to guard on `Object.keys(...).length`.
 */

export default function ReactionRow({
  reactions,
  viewerUserId,
  onToggle,
}: {
  reactions: Record<string, string[]> | undefined;
  viewerUserId: string;
  onToggle: (emoji: string) => void;
}) {
  if (!reactions) return null;
  const entries = Object.entries(reactions).filter(([, ids]) => ids.length > 0);
  if (entries.length === 0) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Reactions">
      {entries.map(([emoji, ids]) => {
        const mine = ids.includes(viewerUserId);
        return (
          <button
            key={emoji}
            type="button"
            onClick={() => onToggle(emoji)}
            aria-label={`${ids.length} ${emoji} ${mine ? '(including you)' : ''}`.trim()}
            aria-pressed={mine}
            className={`inline-flex items-center gap-1 text-[12px] px-2 py-0.5 rounded-full border transition ${
              mine
                ? 'bg-brand-50 border-brand-300 text-brand-700'
                : 'bg-white/80 border-ink-200/70 text-ink-700 hover:bg-ink-50'
            }`}
          >
            <span aria-hidden="true">{emoji}</span>
            {ids.length > 1 && <span className="font-medium">{ids.length}</span>}
          </button>
        );
      })}
    </div>
  );
}
