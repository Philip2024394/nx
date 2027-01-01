/**
 * Sample 2 — chat preferences, client-only persistence.
 *
 * Mirrors the production `@/lib/chat/settings` shape 1:1 so the sample-2
 * settings page presents the same UX, but uses an isolated storage key
 * (`sample2.chat.settings.v1`) so the demo can never collide with a
 * real user's NEX chat preferences. Owner directive 2026-12-30:
 * "reproduce the NX experience, but don't connect it to or alter the
 * real NX chat backend".
 *
 * These preferences do not drive any production transport — ChatBubble
 * is a pure-UI component that accepts callbacks; the sample-2 chat page
 * reads these values to decide whether to show the typing indicator or
 * mark messages read, exactly like production would. Nothing leaves
 * this device.
 */

export interface Sample2ChatSettings {
  notifications: {
    enabled: boolean;
    sound: boolean;
    preview: boolean;
  };
  appearance: {
    bubbleStyle: 'rounded' | 'minimal';
    denseList: boolean;
  };
  privacy: {
    readReceipts: boolean;
    typingIndicator: boolean;
  };
}

export const DEFAULT_SAMPLE2_CHAT_SETTINGS: Sample2ChatSettings = {
  notifications: { enabled: true, sound: true, preview: true },
  appearance: { bubbleStyle: 'minimal', denseList: false },
  privacy: { readReceipts: true, typingIndicator: true },
};

const STORAGE_KEY = 'sample2.chat.settings.v1';

function safeLS(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    const k = `__sample2_chat_probe_${Math.random()}`;
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadSample2ChatSettings(): Sample2ChatSettings {
  const ls = safeLS();
  if (!ls) return DEFAULT_SAMPLE2_CHAT_SETTINGS;
  try {
    const raw = ls.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SAMPLE2_CHAT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<Sample2ChatSettings>;
    return {
      notifications: {
        ...DEFAULT_SAMPLE2_CHAT_SETTINGS.notifications,
        ...(parsed.notifications ?? {}),
      },
      appearance: {
        ...DEFAULT_SAMPLE2_CHAT_SETTINGS.appearance,
        ...(parsed.appearance ?? {}),
      },
      privacy: {
        ...DEFAULT_SAMPLE2_CHAT_SETTINGS.privacy,
        ...(parsed.privacy ?? {}),
      },
    };
  } catch {
    return DEFAULT_SAMPLE2_CHAT_SETTINGS;
  }
}

export function saveSample2ChatSettings(settings: Sample2ChatSettings): boolean {
  const ls = safeLS();
  if (!ls) return false;
  try {
    ls.setItem(STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function isSample2ChatSettingsStorageAvailable(): boolean {
  return safeLS() !== null;
}
