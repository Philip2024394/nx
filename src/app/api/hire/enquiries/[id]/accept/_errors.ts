/**
 * Co-located helpers for POST /api/hire/enquiries/:id/accept.
 *
 * Extracted out of route.ts so that Next.js's App-Router type-check
 * (`OmitWithTag<..., HTTP-verb>`) stays satisfied — a route.ts file is
 * only permitted to export route handlers + known config symbols.
 * Importing from a leading-underscore sibling keeps the module private
 * to the segment while remaining fair game for both the route and the
 * sibling unit test (route.test.ts).
 *
 * Behaviour is byte-identical to the previous inline definitions in
 * route.ts; nothing in the public contract changes.
 */

/**
 * UUID shape gate for the accept route. Pure regex — zero runtime
 * behaviour differs from an inlined form.
 */
export const ACCEPT_ENQUIRY_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Error-code → HTTP status mapper for accept_hire_enquiry's P0001–P0005
 * codes plus supabase_not_bound. Exported for direct unit testing so a
 * regression that silently drops a code into the default 400 bucket is
 * caught before it ships.
 */
export function mapRpcErrorToStatus(code: string): number {
  switch (code) {
    case "supabase_not_bound":
      return 503;
    case "hire_enquiry_not_found":
      return 404;
    case "only_creator_may_accept":
      return 403;
    case "enquiry_not_open":
    case "missing_scope_snapshot":
    case "deadline_must_be_future":
      return 409;
    case "missing_client_request_id":
      return 400;
    default:
      return 400;
  }
}
