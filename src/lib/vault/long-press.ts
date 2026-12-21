/**
 * Chat long-press → Vault save-request event bus.
 *
 * Decoupling choice: chat message bubbles must not import any Vault
 * components directly (they'd pull Vault weight into the chat tree
 * and couple two features that should ship independently). Instead,
 * a long-press on a chat photo dispatches a plain `CustomEvent` on
 * `window`. The Vault overlay listens for it, opens the save-confirm
 * modal, and takes over from there.
 *
 * The event name is namespaced to avoid colliding with DOM events or
 * other feature buses.
 */

export const VAULT_SAVE_REQUEST_EVENT = 'nex:vault-save-request';

export interface VaultSaveRequestDetail {
  /** Full `data:<mime>;base64,<payload>` string of the media to save. */
  dataUrl: string;
  /** Optional message id for provenance; may be omitted. */
  sourceMessageId?: string;
}

/** Fire a save-request. Safe to call during pointer-up handlers. */
export function dispatchVaultSaveRequest(detail: VaultSaveRequestDetail): void {
  if (typeof window === 'undefined') return;
  const ev = new CustomEvent<VaultSaveRequestDetail>(VAULT_SAVE_REQUEST_EVENT, {
    detail,
  });
  window.dispatchEvent(ev);
}

/**
 * React-friendly listener. Returns the unsubscribe fn so callers can
 * pair it with `useEffect` cleanly. Not a hook itself so it stays
 * importable from non-React modules (tests, utility scripts).
 */
export function onVaultSaveRequest(
  cb: (detail: VaultSaveRequestDetail) => void,
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<VaultSaveRequestDetail>).detail;
    if (detail && typeof detail.dataUrl === 'string') cb(detail);
  };
  window.addEventListener(VAULT_SAVE_REQUEST_EVENT, handler);
  return () => window.removeEventListener(VAULT_SAVE_REQUEST_EVENT, handler);
}
