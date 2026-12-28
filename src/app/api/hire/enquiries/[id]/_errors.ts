/**
 * Co-located helpers for GET /api/hire/enquiries/:id.
 *
 * Extracted from route.ts so Next.js's App-Router route-type check
 * (`OmitWithTag<..., HTTP-verb>`) stays satisfied — route.ts may only
 * export route handlers + known config symbols. The leading underscore
 * marks this module as private to the segment; both the sibling
 * route.ts and route.test.ts import from here.
 *
 * Behaviour is byte-identical to the previous inline definitions.
 */

/**
 * UUID shape gate for the read route. Pure regex.
 */
export const READ_ENQUIRY_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Error-code → HTTP status mapper for the read route. Exported for
 * direct unit testing so a regression that silently drops a code into
 * the default 400 bucket is caught before it ships.
 */
export function mapReadErrorToStatus(code: string): number {
  switch (code) {
    case "supabase_not_bound":
      return 503;
    case "not_participant":
      return 403;
    default:
      return 400;
  }
}
