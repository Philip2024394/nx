'use client';

/**
 * MessageActions — contextual action menu for a single chat message.
 *
 * Opens from a kebab trigger on the message row (built into ChatBubble)
 * and exposes the WhatsApp/iMessage action set that applies to the
 * message's authorship:
 *
 *   - React (opens a compact 6-emoji quick row + "More" → EmojiPicker)
 *   - Reply (fires `onReply(message)` to raise the compose-level quote strip)
 *   - Copy (writes `message.body` to the clipboard; no server call)
 *   - Delete for everyone (sender-only, calls `onDelete(message)`)
 *   - Delete for me (device-local, non-destructive to server record)
 *
 * The menu is keyboard-reachable: Escape closes; focus returns to the
 * trigger via the parent's own ref handling. Clicks outside dismiss.
 *
 * A short "Reactions unavailable" label is shown when the server has
 * rejected the last toggle (e.g. `conversation_closed`), so the user
 * never sees a silent no-op.
 */

import { useEffect, useRef, useState } from 'react';
import EmojiPicker from './EmojiPicker';

export interface MessageActionsTarget {
  id: string;
  body: string;
  mine: boolean;
  deletedForEveryoneAt?: string | null;
}

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;

export default function MessageActions({
  target,
  onReact,
  onReply,
  onCopy,
  onDelete,
  onDeleteForMe,
  onClose,
}: {
  target: MessageActionsTarget;
  onReact?: (emoji: string) => void | Promise<void>;
  onReply?: () => void;
  onCopy?: () => void;
  onDelete?: () => void | Promise<void>;
  onDeleteForMe?: () => void;
  onClose: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDocClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDocClick);
    };
  }, [onClose]);

  async function handleReact(emoji: string) {
    if (!onReact) return;
    try {
      await onReact(emoji);
      onClose();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not add reaction');
    }
  }

  async function handleCopy() {
    if (onCopy) onCopy();
    try {
      await navigator.clipboard.writeText(target.body);
      setNotice('Copied');
      // Close after a short beat so the user can read the confirmation.
      setTimeout(onClose, 450);
    } catch {
      setNotice('Clipboard unavailable in this browser');
    }
  }

  const deleted = !!target.deletedForEveryoneAt;

  return (
    <div
      ref={rootRef}
      role="menu"
      aria-label="Message actions"
      className="w-[240px] bg-white border border-ink-200 rounded-lg shadow-lg overflow-hidden"
    >
      {!deleted && (
        <div className="flex items-center justify-between gap-1 px-2 py-2 border-b border-ink-100">
          {QUICK_REACTIONS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => handleReact(e)}
              aria-label={`React with ${e}`}
              title={`React with ${e}`}
              className="h-9 w-9 grid place-items-center text-lg rounded-full hover:bg-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <span aria-hidden="true">{e}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label="More reactions"
            aria-expanded={expanded}
            className="h-9 w-9 grid place-items-center text-sm rounded-full hover:bg-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <span aria-hidden="true">+</span>
          </button>
        </div>
      )}
      {expanded && (
        <div className="p-2 border-b border-ink-100">
          <EmojiPicker
            onPick={(emoji) => handleReact(emoji)}
            onClose={() => setExpanded(false)}
          />
        </div>
      )}
      <div role="none" className="flex flex-col py-1">
        {!deleted && onReply && (
          <MenuItem onClick={() => { onReply(); onClose(); }} label="Reply" />
        )}
        {!deleted && (
          <MenuItem onClick={handleCopy} label="Copy text" />
        )}
        {!deleted && onDeleteForMe && (
          <MenuItem
            onClick={() => { onDeleteForMe(); onClose(); }}
            label="Delete for me"
          />
        )}
        {!deleted && target.mine && onDelete && (
          <MenuItem
            destructive
            onClick={async () => {
              try {
                await onDelete();
                onClose();
              } catch (err) {
                setNotice(err instanceof Error ? err.message : 'Could not delete');
              }
            }}
            label="Delete for everyone"
          />
        )}
      </div>
      {notice && (
        <div role="status" aria-live="polite" className="px-3 py-1.5 text-[11px] text-ink-600 border-t border-ink-100 bg-ink-50">
          {notice}
        </div>
      )}
    </div>
  );
}

function MenuItem({ label, onClick, destructive = false }: { label: string; onClick: () => void; destructive?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`text-left px-3 py-2 text-sm hover:bg-ink-50 focus:outline-none focus:bg-ink-50 ${destructive ? 'text-red-700' : 'text-ink-900'}`}
    >
      {label}
    </button>
  );
}
