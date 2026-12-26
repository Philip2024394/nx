/**
 * NEX Hire — intake + brief data contract (owner-approved 2026-12-26).
 *
 * This file is deliberately NEUTRAL about NEX's eventual commercial
 * model. Nothing here declares, promises, or assumes any commission
 * rate, subscription model, or payment flow. Payment and commercial
 * terms are expressed at the UI/surface layer and are free to change
 * without reshaping any of these types.
 *
 * The same shape is designed to support non-creator commission work
 * later (any party commissioning work from any other party), which is
 * why types are named around "intake / brief / party" rather than
 * "creator package purchase."
 *
 * Isolation:
 *   - These types are referenced by `/demo/hire` and `/demo/chat`.
 *   - Operational Supabase/claim/OTP persistence is REMAINING/BLOCKED
 *     and lives outside this file.
 *   - Demo-only attachment references are blob URLs valid for the
 *     life of a browser tab; operational attachment storage is a
 *     separate concern not modelled here.
 */

/** ISO 4217 currency code — sourced from the service being hired,
 *  never hardcoded. */
export type CurrencyCode = string;

/** Customer's budget intent — three modes. "Open" means the customer
 *  does not want to invent a number before talking to the creator. */
export type BudgetIntent =
  | { kind: 'fixed'; amountMinor: number; currency: CurrencyCode }
  | { kind: 'range'; minMinor: number; maxMinor: number; currency: CurrencyCode }
  | { kind: 'open' };

/** Demo-local attachment reference.
 *
 *  `previewUrl` is a TRANSIENT blob URL only valid for the lifetime of
 *  the document that created it. It is OMITTED from the sessionStorage
 *  handoff payload because the Hire page revokes its blob URLs on
 *  unmount. The Chat page recreates fresh blob URLs from the
 *  attachment blobs stored in IndexedDB (`hire-attachment-store.ts`).
 *
 *  Operational attachment persistence is a separate task and MUST
 *  replace this shape. */
export interface AttachmentRef {
  clientId: string;
  filename: string;
  sizeBytes: number;
  mimeType: string;
  /** Transient. Present in-memory on the page that created the blob;
   *  absent after serialization/rehydration until re-created from
   *  IndexedDB. */
  previewUrl?: string;
}

/** The hiring route the customer selected. Advertised packages must
 *  NEVER be compulsory — the customer can switch between routes at
 *  any time. */
export type HireRoute = 'advertised' | 'custom';

export interface AdvertisedBrief {
  route: 'advertised';
  packageId: string;
  notesToCreator: string;
  attachments: AttachmentRef[];
}

export interface CustomBrief {
  route: 'custom';
  typeOfWork?: string;
  /** The ONLY required field on a custom brief. Owner-approved
   *  minimum 2026-12-26: description alone is sufficient to start a
   *  conversation. Budget defaults to `{ kind: 'open' }`. */
  description: string;
  deliverables?: string;
  scope?: string;
  budget: BudgetIntent;
  deadlineISO?: string;
  location?: string;
  notesToCreator?: string;
  attachments: AttachmentRef[];
}

export type HireBrief = AdvertisedBrief | CustomBrief;

/** The full intake payload passed from Hire → Chat. */
export interface HireIntake {
  // Party being commissioned
  creatorId: string;
  creatorDisplayName: string;
  creatorHandle: string;
  creatorProfileImage: string;
  /** Pulled from `DemoCreatorService.creator.rating`. Never fabricated. */
  creatorRating: number;

  // Service referral context — preserved regardless of chosen route
  serviceId: string;
  serviceName: string;
  serviceTagline: string;

  /** Currency configured on the service. */
  currency: CurrencyCode;

  /** The package the customer originally landed on, preserved as
   *  REFERRAL CONTEXT even when the chosen route is 'custom'. This
   *  honors the "don't lose original gig attribution on route switch"
   *  amendment. */
  originatingPackageId?: string;

  /** Customer's chosen route + brief. */
  brief: HireBrief;

  createdAtISO: string;
}

/** sessionStorage key for a handoff payload. */
export function hireIntakeStorageKey(conversationId: string): string {
  return `nex:demo:hire-intake:${conversationId}`;
}

/** Format a minor-unit amount against a currency code. */
export function formatHireAmount(minor: number, currency: CurrencyCode): string {
  const whole = Math.floor(minor / 100);
  const frac = String(Math.abs(minor % 100)).padStart(2, '0');
  return `${currency} ${whole}.${frac}`;
}

/** Human-readable byte size for the attachment list. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
