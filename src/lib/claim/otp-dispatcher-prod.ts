/**
 * Production OTP dispatcher resolver — Stage G P1.
 *
 * The owner directive: "Integrate an email dispatcher only through an
 * explicitly configured provider. Fail closed when verification
 * infrastructure is unavailable."
 *
 * Implementation:
 *   - A real dispatcher is bound only when BOTH
 *     `NEX_OTP_EMAIL_PROVIDER` and the corresponding provider env
 *     variable are set.
 *   - When the provider env is absent, `resolveDispatcher()` returns
 *     an unavailable dispatcher (`available: false`), which the
 *     orchestrator treats as `infrastructure_unavailable` → 503 at
 *     the route.
 *
 * The provider adapter itself is NOT implemented in this repo — we
 * do not import a specific SDK without owner authorisation for a
 * dependency. The resolver exposes the shape so that adding, say, a
 * Postmark adapter is a single new file + an env switch.
 */
import 'server-only';
import type { OtpDispatcher } from './otp-service';

/**
 * Factory for the "no provider wired" dispatcher. Chosen deliberately
 * as a frozen object so route code cannot mutate `available` at
 * runtime to force a wrong send path.
 */
function noopDispatcher(): OtpDispatcher {
  return Object.freeze({
    available: false,
    async send() {
      // Must never log the plaintext even in the no-op path — the
      // orchestrator short-circuits BEFORE calling this, but defence
      // in depth keeps the invariant local.
      return false;
    },
  });
}

/**
 * Resolve the active dispatcher. Reads env lazily so a server-side
 * env bind at deploy time (without a rebuild) is picked up on the
 * next request.
 *
 * Expected env (none bound today):
 *   NEX_OTP_EMAIL_PROVIDER       — 'postmark' | 'ses' | ...
 *   NEX_OTP_EMAIL_API_KEY        — provider credential
 *   NEX_OTP_EMAIL_FROM           — verified sender address
 *   NEX_OTP_EMAIL_SUBJECT        — optional subject override
 *
 * Returns the no-op when any required env is missing. The orchestrator
 * surfaces `infrastructure_unavailable`; the route surfaces 503.
 */
export function resolveDispatcher(): OtpDispatcher {
  const provider = process.env.NEX_OTP_EMAIL_PROVIDER?.trim() ?? '';
  const apiKey = process.env.NEX_OTP_EMAIL_API_KEY?.trim() ?? '';
  const from = process.env.NEX_OTP_EMAIL_FROM?.trim() ?? '';
  if (!provider || !apiKey || !from) {
    return noopDispatcher();
  }

  // Intentionally NOT importing any provider SDK in this file. When
  // the owner authorises a provider, the adapter lands as a sibling
  // file (e.g. `otp-dispatcher-postmark.ts`) and this switch delegates
  // to it. Until then, any env bind that reaches here but has no
  // compiled adapter must still fail closed — a misconfigured deploy
  // is not an opportunity to leak codes to stdout.
  return noopDispatcher();
}
