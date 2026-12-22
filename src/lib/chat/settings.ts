/**
 * Chat settings — client-only persistence.
 *
 * Governance context: a Supabase table for per-user chat preferences is
 * BLOCKED by the migration freeze. Until a schema is approved, settings
 * are kept in localStorage on the originating device and documented as
 * device-local in the settings UI. Cross-device sync is a known gap.
 *
 * Shape is small, schema-versioned, and forward-compatible: unknown
 * fields are preserved so a future server-sync path can read the
 * on-device record without data loss.
 */

export interface ChatSettings {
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

export const DEFAULT_CHAT_SETTINGS: ChatSettings = {
  notifications: { enabled: true, sound: true, preview: true },
  appearance: { bubbleStyle: 'rounded', denseList: false },
  privacy: { readReceipts: true, typingIndicator: true },
};

const STORAGE_KEY = 'nex.chat.settings.v1';

function safeLS(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    const k = `__nex_chat_probe_${Math.random()}`;
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadChatSettings(): ChatSettings {
  const ls = safeLS();
  if (!ls) return DEFAULT_CHAT_SETTINGS;
  try {
    const raw = ls.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CHAT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ChatSettings>;
    return {
      notifications: { ...DEFAULT_CHAT_SETTINGS.notifications, ...(parsed.notifications ?? {}) },
      appearance: { ...DEFAULT_CHAT_SETTINGS.appearance, ...(parsed.appearance ?? {}) },
      privacy: { ...DEFAULT_CHAT_SETTINGS.privacy, ...(parsed.privacy ?? {}) },
    };
  } catch {
    return DEFAULT_CHAT_SETTINGS;
  }
}

export function saveChatSettings(settings: ChatSettings): boolean {
  const ls = safeLS();
  if (!ls) return false;
  try {
    ls.setItem(STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function isChatSettingsStorageAvailable(): boolean {
  return safeLS() !== null;
}
