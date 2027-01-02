/**
 * NEX City Phase 7 — "Back to street" memory.
 *
 * Owner-sealed invariant (2027-01-01):
 *   When a visitor presses ENTER SHOP from a virtual street, the
 *   journey home must land them on the SAME street at the SAME slot —
 *   not the district index, not the city home. That detail is what
 *   makes exploration feel natural rather than like a search-result
 *   page.
 *
 * Storage contract:
 *   • Key: `nex-city:return-to-street:v1` in sessionStorage. It is
 *     intentionally sessionStorage, not localStorage — the memory is
 *     for the current browsing session only. Close the tab and it's
 *     gone.
 *   • Payload: `{districtSlug, streetSlug, slotIndex, businessId,
 *     enteredAt}`. businessId is stored so we can verify the user came
 *     back from the shop they actually entered (defence against a
 *     stale memory from an earlier shop).
 *   • On read, corrupt JSON or shape mismatch returns null — never
 *     throws. The banner is a nicety; it must not crash navigation.
 *
 * This module is pure data — no React, no DOM. A thin client banner
 * component consumes it.
 */

export const RETURN_TO_STREET_KEY = 'nex-city:return-to-street:v1';

export interface ReturnToStreetMemory {
  districtSlug: string;
  streetSlug: string;
  slotIndex: number;
  businessId: string;
  /** v3 — placement id the visitor entered FROM. Required so a merchant
   *  present on multiple streets resolves back to the exact placement,
   *  not just "any placement for this business". */
  placementId: string;
  enteredAt: number;
}

function isMemory(x: unknown): x is ReturnToStreetMemory {
  if (!x || typeof x !== 'object') return false;
  const m = x as Record<string, unknown>;
  return (
    typeof m.districtSlug === 'string' &&
    m.districtSlug.length > 0 &&
    typeof m.streetSlug === 'string' &&
    m.streetSlug.length > 0 &&
    typeof m.slotIndex === 'number' &&
    Number.isInteger(m.slotIndex) &&
    m.slotIndex >= 0 &&
    typeof m.businessId === 'string' &&
    m.businessId.length > 0 &&
    typeof m.placementId === 'string' &&
    m.placementId.length > 0 &&
    typeof m.enteredAt === 'number'
  );
}

export function readReturnToStreet(
  storage: Pick<Storage, 'getItem'>,
): ReturnToStreetMemory | null {
  let raw: string | null;
  try {
    raw = storage.getItem(RETURN_TO_STREET_KEY);
  } catch {
    // Some privacy modes throw when sessionStorage is accessed.
    return null;
  }
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!isMemory(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeReturnToStreet(
  storage: Pick<Storage, 'setItem'>,
  memory: ReturnToStreetMemory,
): void {
  try {
    storage.setItem(RETURN_TO_STREET_KEY, JSON.stringify(memory));
  } catch {
    // Storage full / private mode — drop silently.
  }
}

export function clearReturnToStreet(
  storage: Pick<Storage, 'removeItem'>,
): void {
  try {
    storage.removeItem(RETURN_TO_STREET_KEY);
  } catch {
    // no-op
  }
}

/**
 * Build the href we return to. We land on the district page with a
 * URL fragment naming the slot, so even without JS the browser scrolls
 * the intended grid into view. The district page is canonical; we do
 * NOT invent per-street routes.
 */
export function returnHref(memory: ReturnToStreetMemory): string {
  const slug = encodeURIComponent(memory.districtSlug);
  return `/nex-city/district/${slug}#slot-${memory.slotIndex}`;
}

/**
 * Validate that a freshly-loaded shop adapter matches the memory.
 * Returns the memory if it is consistent with this businessId, or null
 * if the memory belongs to a different entry and should be ignored.
 * (We do NOT clear it — the visitor may navigate back and we want the
 * memory intact for the shop they actually came from.)
 */
export function validateForBusiness(
  memory: ReturnToStreetMemory | null,
  businessId: string,
): ReturnToStreetMemory | null {
  if (!memory) return null;
  if (memory.businessId !== businessId) return null;
  return memory;
}
