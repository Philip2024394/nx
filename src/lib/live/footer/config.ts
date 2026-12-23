/**
 * NEX Live footer — configuration constants.
 *
 * Owner-sealed 2026-12-23 (standing requirement, binds future sponsorship
 * changes): the Live footer MUST always display a landscape product-card
 * area — paid first, organic fallback, discovery state if nothing eligible.
 *
 * Per the Batch B seven-corrections rule (#4), capacity limits and window
 * lengths are NEVER hardcoded in the state machine, API, or tests. Everyone
 * imports from this module.
 */

/** Organic placement window — a selected product sits in rotation this many
 *  days before it is evicted and a new product is selected. The 7-day window
 *  belongs to the PLACEMENT CYCLE, not to each view. Views do not reset it. */
export const ORGANIC_WINDOW_DAYS = 7;

/** Maximum footer slots — matches the owner-sealed 2026-12-22 shelf cap. */
export const FOOTER_MAX_SLOTS = 6;

/** Cards rendered without horizontal scroll on mobile widths (390 / 360). */
export const FOOTER_VISIBLE_AT_REST_MOBILE = 2;

/** Cards rendered without horizontal scroll on desktop widths (≥ 1024). */
export const FOOTER_VISIBLE_AT_REST_DESKTOP = 3;

/**
 * Fair-exposure cooldown — the minimum time that must elapse between
 * successive selections of the SAME shop owner's products when other
 * eligible owners are available. Owner default D3: persisted + configurable.
 *
 * The cooldown is advisory, not absolute: if every eligible owner is inside
 * the cooldown window, rotation still proceeds (otherwise a near-empty pool
 * would starve the footer).
 */
export const FAIR_EXPOSURE_COOLDOWN_HOURS = 24;

/**
 * Source tag applied to deep links so downstream Shop analytics can tell
 * paid-footer clicks apart from organic-footer clicks.
 */
export const FOOTER_SOURCE_ORGANIC = 'live_footer_organic';
export const FOOTER_SOURCE_PAID = 'live_footer_paid';
