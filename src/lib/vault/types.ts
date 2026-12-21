/**
 * NEX Vault — shared types.
 *
 * Safe to import from both server and client. Keeps the private-media
 * domain language identical across the stack.
 */

export type VaultItemKind = 'photo' | 'video';

export interface VaultItem {
  id: string;
  kind: VaultItemKind;
  mimeType: string;
  sizeBytes: number;
  savedAt: string;
  /** Short-TTL signed URL. Client treats this as opaque, re-requests on refresh. */
  signedUrl: string;
  /** ISO timestamp — when the signed URL stops being valid. */
  signedUrlExpiresAt: string;
}

export interface VaultQuota {
  bytesUsed: number;
  bytesCap: number;
  itemCount: number;
  itemCap: number;
}

export type VaultUnlockState =
  | { status: 'no-pin' }
  | { status: 'locked' }
  | { status: 'cooldown'; until: string; attempts: number }
  | { status: 'unlocked'; expiresAt: string };

export interface VaultSession {
  /** True if the server has a PIN set for this owner. */
  hasPin: boolean;
  unlock: VaultUnlockState;
}

export interface VaultEntitlementView {
  tier: 'free' | 'business';
  state: 'active' | 'grace' | 'locked';
  graceUntil: string | null;
  /** True when adds are permitted (tier=business, state=active). */
  canSave: boolean;
  /** True when browse/retrieval is permitted (tier=business, state in active|grace). */
  canRead: boolean;
}

/** Accepted MIME types for Vault v1 (photos + videos). */
export const VAULT_ALLOWED_MIME = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export const VAULT_MAX_BYTES_PER_ITEM = 15 * 1024 * 1024; // 15 MiB cap
export const VAULT_SIGNED_URL_TTL_SECONDS = 60;
