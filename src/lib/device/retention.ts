/**
 * Retention policy for free-personal messages already written to the
 * server JSON mock (`data/store.json`) BEFORE Part D wired the
 * device-local path.
 *
 * Context (owner directive):
 *   "Before strict mode is enabled, Claude must also identify what
 *    happens to existing free personal messages already held in
 *    store.json. They cannot simply be ignored: the application
 *    needs an explicit retention and transition policy."
 *
 * The decision recorded here:
 *
 *   1. LEGACY ROWS ARE READ-ONLY.
 *      Messages already in `store.json` on the day Part D ships are
 *      treated as legacy server-mediated history. They continue to
 *      load into the sender's view on first read so no user sees a
 *      sudden "empty conversation", but the device-local repository
 *      promotes them to device-owned records (`saveFromServer`) the
 *      first time the client reads them.
 *
 *   2. NO NEW LEGACY ROWS AFTER THE FLIP.
 *      Once strict mode is enabled, the server MUST reject new
 *      free-personal writes. Any row written to `store.json` after
 *      that flip is a BUG and must be surfaced by the policy
 *      regression tests — not silently inherited.
 *
 *   3. ONE-SHOT MIGRATION, NOT CONTINUOUS SYNC.
 *      The device absorbs a legacy row EXACTLY ONCE. It does not
 *      poll the server for legacy rows on each load. The condition
 *      is "server returns a row whose server id has never been
 *      written to the device" — on that first observation, the
 *      device saves it as an `accepted` record (the server mediator
 *      holds it, but we have no proof the recipient has read it).
 *      Subsequent reads are a no-op because the device row already
 *      covers it. A separately observed `readAt` from the server is
 *      still rendered via the read-ticks path — delivery state and
 *      read state are tracked independently.
 *
 *   4. NO SERVER-SIDE DELETION FROM THIS WORKSTREAM.
 *      The owner may decide to purge `store.json` server-side later.
 *      Part D DOES NOT rewrite `data/store.json`. That would be a
 *      destructive action requiring a separate owner decision — see
 *      global rule: "only take risky actions carefully, and when in
 *      doubt, ask before acting."
 *
 *   5. NO ATTACHMENT LEGACY.
 *      Attachments were already rejected server-side (413
 *      `attachment_not_supported_on_server`), so there is no
 *      base64-in-JSON history to migrate. Only the plain-text
 *      message rows are legacy-visible.
 *
 * This file documents the policy. The actual absorption step is a
 * three-line call site in `ChatView` — see the `useEffect` that
 * loads the conversation on mount. Keeping the rule in its own
 * module means a future workstream can swap it (e.g. "purge after
 * N days") without hunting through component code.
 */

/**
 * Is this server row a plausible legacy row that the device should
 * absorb? The predicate is deliberately conservative:
 *
 *   - It must have a server id, a body, a createdAt, and a sender.
 *   - It must NOT look like an attachment prefix wrapper — the
 *     server rejects those on write today, so any such row must be
 *     a pre-reject artefact and should be ignored rather than
 *     promoted to the device record.
 */
const ATTACHMENT_PREFIXES = ['[📎 attachment]\n', '[📷 photo]\n'] as const;

export function isAbsorbableLegacyServerMessage(input: {
  id?: unknown;
  body?: unknown;
  createdAt?: unknown;
  senderUserId?: unknown;
}): boolean {
  if (typeof input.id !== 'string' || input.id.length === 0) return false;
  if (typeof input.body !== 'string' || input.body.length === 0) return false;
  if (typeof input.createdAt !== 'string' || input.createdAt.length === 0) return false;
  if (typeof input.senderUserId !== 'string' || input.senderUserId.length === 0) return false;
  for (const p of ATTACHMENT_PREFIXES) {
    if (input.body.startsWith(p)) return false;
  }
  return true;
}
