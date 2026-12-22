'use client';

/**
 * EmojiPicker — self-contained Unicode emoji picker.
 *
 * Why no library:
 *   - The D:\nx governance posture (OWNER-SEALED 2026-12-21 / 2026-12-22)
 *     forbids introducing new dependencies without separate authorisation.
 *   - A curated inline list keeps the picker predictable, keyboard-reachable,
 *     and fast on mobile, and avoids the ~400KB bundle cost of the common
 *     emoji-mart class of libraries.
 *
 * Scope:
 *   - 6 categories, ~24 emoji each, grouped by common use (Smileys, Gestures,
 *     Hearts, Nature, Food, Objects). Enough coverage for chat without
 *     drowning the user.
 *   - Simple text filter across short labels.
 *   - Fires `onPick(emoji)` with the raw Unicode codepoints; the parent
 *     decides whether to append to a compose buffer or call /react.
 *
 * Accessibility:
 *   - Categories are rendered as `<section>` + visually hidden heading so
 *     a screen reader can skip between sections.
 *   - Each emoji button has a `label` as aria-label and visible text is
 *     the emoji itself (which VoiceOver/NVDA already name correctly).
 */

import { useMemo, useState } from 'react';

type EmojiEntry = { c: string; label: string };
type Category = { name: string; items: EmojiEntry[] };

const CATEGORIES: Category[] = [
  {
    name: 'Smileys',
    items: [
      { c: '😀', label: 'grinning' }, { c: '😃', label: 'smiley' }, { c: '😄', label: 'smile' },
      { c: '😁', label: 'grin' }, { c: '😆', label: 'laughing' }, { c: '😅', label: 'sweat smile' },
      { c: '🤣', label: 'rofl' }, { c: '😂', label: 'joy' }, { c: '🙂', label: 'slight smile' },
      { c: '😉', label: 'wink' }, { c: '😊', label: 'blush' }, { c: '😇', label: 'innocent' },
      { c: '🥰', label: 'in love' }, { c: '😍', label: 'heart eyes' }, { c: '🤩', label: 'star struck' },
      { c: '😘', label: 'kiss' }, { c: '😋', label: 'yum' }, { c: '😛', label: 'tongue' },
      { c: '🤔', label: 'thinking' }, { c: '😐', label: 'neutral' }, { c: '😶', label: 'no mouth' },
      { c: '🙄', label: 'eye roll' }, { c: '😏', label: 'smirk' }, { c: '😴', label: 'sleep' },
    ],
  },
  {
    name: 'Gestures',
    items: [
      { c: '👍', label: 'thumbs up' }, { c: '👎', label: 'thumbs down' }, { c: '👏', label: 'clap' },
      { c: '🙌', label: 'raised hands' }, { c: '🙏', label: 'pray' }, { c: '🤝', label: 'handshake' },
      { c: '✌️', label: 'victory' }, { c: '🤞', label: 'fingers crossed' }, { c: '🤘', label: 'rock on' },
      { c: '👌', label: 'ok' }, { c: '🤌', label: 'pinched fingers' }, { c: '👊', label: 'fist' },
      { c: '✊', label: 'raised fist' }, { c: '💪', label: 'muscle' }, { c: '👋', label: 'wave' },
      { c: '🤙', label: 'call me' }, { c: '👉', label: 'point right' }, { c: '👈', label: 'point left' },
      { c: '👆', label: 'point up' }, { c: '👇', label: 'point down' }, { c: '☝️', label: 'index up' },
      { c: '🖐️', label: 'hand' }, { c: '🤚', label: 'raised back of hand' }, { c: '✋', label: 'high five' },
    ],
  },
  {
    name: 'Hearts',
    items: [
      { c: '❤️', label: 'red heart' }, { c: '🧡', label: 'orange heart' }, { c: '💛', label: 'yellow heart' },
      { c: '💚', label: 'green heart' }, { c: '💙', label: 'blue heart' }, { c: '💜', label: 'purple heart' },
      { c: '🖤', label: 'black heart' }, { c: '🤍', label: 'white heart' }, { c: '🤎', label: 'brown heart' },
      { c: '💔', label: 'broken heart' }, { c: '❣️', label: 'heart exclamation' }, { c: '💕', label: 'two hearts' },
      { c: '💞', label: 'revolving hearts' }, { c: '💓', label: 'beating heart' }, { c: '💗', label: 'growing heart' },
      { c: '💖', label: 'sparkling heart' }, { c: '💘', label: 'heart arrow' }, { c: '💝', label: 'heart gift' },
      { c: '💟', label: 'heart decoration' }, { c: '♥️', label: 'heart suit' }, { c: '💌', label: 'love letter' },
      { c: '💋', label: 'kiss mark' }, { c: '💯', label: 'hundred' }, { c: '💫', label: 'dizzy' },
    ],
  },
  {
    name: 'Nature',
    items: [
      { c: '🌸', label: 'cherry blossom' }, { c: '🌹', label: 'rose' }, { c: '🌻', label: 'sunflower' },
      { c: '🌼', label: 'blossom' }, { c: '🌺', label: 'hibiscus' }, { c: '🌷', label: 'tulip' },
      { c: '🌱', label: 'seedling' }, { c: '🌿', label: 'herb' }, { c: '🍀', label: 'four leaf clover' },
      { c: '🌳', label: 'tree' }, { c: '🌴', label: 'palm tree' }, { c: '🌵', label: 'cactus' },
      { c: '🐶', label: 'dog' }, { c: '🐱', label: 'cat' }, { c: '🐭', label: 'mouse' },
      { c: '🐹', label: 'hamster' }, { c: '🐰', label: 'rabbit' }, { c: '🦊', label: 'fox' },
      { c: '🐻', label: 'bear' }, { c: '🐼', label: 'panda' }, { c: '🦁', label: 'lion' },
      { c: '🐨', label: 'koala' }, { c: '🐯', label: 'tiger' }, { c: '🐮', label: 'cow' },
    ],
  },
  {
    name: 'Food',
    items: [
      { c: '🍎', label: 'apple' }, { c: '🍊', label: 'orange' }, { c: '🍋', label: 'lemon' },
      { c: '🍌', label: 'banana' }, { c: '🍉', label: 'watermelon' }, { c: '🍇', label: 'grapes' },
      { c: '🍓', label: 'strawberry' }, { c: '🫐', label: 'blueberries' }, { c: '🍒', label: 'cherries' },
      { c: '🍑', label: 'peach' }, { c: '🥭', label: 'mango' }, { c: '🍍', label: 'pineapple' },
      { c: '🥑', label: 'avocado' }, { c: '🥒', label: 'cucumber' }, { c: '🌶️', label: 'pepper' },
      { c: '🌽', label: 'corn' }, { c: '🥕', label: 'carrot' }, { c: '🥔', label: 'potato' },
      { c: '🍞', label: 'bread' }, { c: '🥐', label: 'croissant' }, { c: '🧀', label: 'cheese' },
      { c: '🍔', label: 'burger' }, { c: '🍕', label: 'pizza' }, { c: '🍰', label: 'cake' },
    ],
  },
  {
    name: 'Objects',
    items: [
      { c: '🎉', label: 'party popper' }, { c: '🎊', label: 'confetti ball' }, { c: '🎁', label: 'gift' },
      { c: '🎈', label: 'balloon' }, { c: '🎂', label: 'birthday cake' }, { c: '🏆', label: 'trophy' },
      { c: '⭐', label: 'star' }, { c: '🌟', label: 'glowing star' }, { c: '✨', label: 'sparkles' },
      { c: '🔥', label: 'fire' }, { c: '💥', label: 'boom' }, { c: '💡', label: 'lightbulb' },
      { c: '📷', label: 'camera' }, { c: '📱', label: 'phone' }, { c: '💻', label: 'laptop' },
      { c: '🎵', label: 'musical note' }, { c: '🎶', label: 'musical notes' }, { c: '📚', label: 'books' },
      { c: '✏️', label: 'pencil' }, { c: '📝', label: 'memo' }, { c: '📌', label: 'pin' },
      { c: '🔑', label: 'key' }, { c: '🔒', label: 'lock' }, { c: '🏠', label: 'home' },
    ],
  },
];

export default function EmojiPicker({ onPick, onClose }: { onPick: (emoji: string) => void; onClose?: () => void }) {
  const [query, setQuery] = useState('');
  const normalized = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!normalized) return CATEGORIES;
    return CATEGORIES
      .map((cat) => ({
        ...cat,
        items: cat.items.filter((e) => e.label.includes(normalized)),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [normalized]);

  return (
    <div
      role="dialog"
      aria-label="Emoji picker"
      className="w-[320px] max-h-[360px] bg-white border border-ink-200 rounded-lg shadow-lg flex flex-col overflow-hidden"
    >
      <div className="flex items-center gap-2 p-2 border-b border-ink-100">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search emoji"
          aria-label="Search emoji"
          className="flex-1 min-w-0 px-2 py-1 text-sm border border-ink-200 rounded focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close emoji picker"
            className="shrink-0 text-xs px-2 py-1 rounded text-ink-600 hover:bg-ink-100"
          >
            Close
          </button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 && (
          <div className="p-4 text-sm text-ink-500 text-center">No emoji matches &ldquo;{query}&rdquo;.</div>
        )}
        {filtered.map((cat) => (
          <section key={cat.name} aria-label={cat.name} className="p-2">
            <h3 className="sr-only">{cat.name}</h3>
            <div className="text-[11px] uppercase tracking-wide text-ink-500 font-semibold mb-1">{cat.name}</div>
            <div className="grid grid-cols-8 gap-1">
              {cat.items.map((e) => (
                <button
                  key={e.c}
                  type="button"
                  onClick={() => onPick(e.c)}
                  aria-label={e.label}
                  title={e.label}
                  className="h-8 w-8 grid place-items-center text-xl rounded hover:bg-ink-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <span aria-hidden="true">{e.c}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
