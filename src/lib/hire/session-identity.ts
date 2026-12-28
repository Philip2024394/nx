/**
 * NEX Hire — account-bound session identity gate (Stage D · Priority 1).
 *
 * The existing Hire routes already resolve `customerUserId` / `creatorUserId`
 * from the HMAC `nex_sid` cookie (never from the request body). That protects
 * against body spoofing but does NOT yet distinguish a freshly-minted guest
 * cookie from a claimed account. Hire is a payment-adjacent system — the
 * server must refuse to transact Hire with a guest identity.
 *
 * This module centralises three guards every Hire write route needs:
 *
 *   1. `requireClaimedHireActor()` — resolve the HMAC session visitor AND
 *      require `state === 'claimed'`. Guests are rejected with 401
 *      `account_not_claimed`. A visitor that bypassed the Edge middleware
 *      and only has a transient id is rejected with 401 `session_missing`.
 *
 *   2. `rejectSelfPair()` — pure predicate. Prevents a user from acting as
 *      both sides of a Hire transaction (e.g. accepting their own enquiry,
 *      reviewing their own project). Any such attempt returns 409
 *      `self_party_forbidden` — never 500, never silently allowed.
 *
 *   3. `isClaimed()` — tiny re-usable predicate used by the UI shell.
 *
 * Why not Supabase Auth?
 *   The audit (Stage D) confirms NX does not use `supabase.auth.*` and has
 *   no `@supabase/ssr` bridge. Introducing it would create a parallel
 *   identity system. The existing HMAC session + `claimed` state is the
 *   canonical NX identity; email-OTP hardening is the next layer and
 *   depends on migrations 0018+0022 being applied.
 *
 * Future layer (not in this module):
 *   When migration 0018 is applied, the UI should require
 *   `email_verified_at IS NOT NULL` before opening a Hire write path. The
 *   `requireVerifiedEmail` guard will slot in alongside `requireClaimed`
 *   here. Shape left open so this module does not need to be rewritten.
 */
import "server-only";
import { NextResponse } from "next/server";
import { getOrCreateVisitor } from "@/lib/session/session";
import type { NexUser } from "@/lib/types";
import {
  isClaimed as isClaimedPure,
  rejectSelfPair as rejectSelfPairPure,
  type SelfPartyFailure,
} from "./http-contract";

/**
 * Outcome shape used by every Hire route gate. Keep this small — it matches
 * the error-code / message / status trio already used by Stripe + Vault
 * routes so the client-side error toast logic doesn't need a branch per
 * error family.
 */
export interface HireActorFailure {
  ok: false;
  code:
    | "session_missing"
    | "account_not_claimed"
    | "self_party_forbidden";
  message: string;
  status: number;
}

export interface HireActorSuccess {
  ok: true;
  visitor: NexUser;
}

export type HireActorOutcome = HireActorSuccess | HireActorFailure;

/**
 * Pure predicate re-exports. These live in `./http-contract` so they can
 * be unit-tested without dragging `next/server` into the test process.
 * The re-exports preserve the long-standing import surface (`from
 * "@/lib/hire/session-identity"`) used by Hire route handlers.
 */
export const isClaimed = isClaimedPure;

export function rejectSelfPair(
  partyA: string,
  partyB: string,
): HireActorFailure | null {
  const result: SelfPartyFailure | null = rejectSelfPairPure(partyA, partyB);
  // SelfPartyFailure is structurally a HireActorFailure (self_party_forbidden
  // is in the HireActorFailure code union). The explicit widening keeps
  // call-site types unchanged.
  return result;
}

/**
 * Resolve the HMAC session AND require `state === 'claimed'`.
 *
 * Why not just check state at each call site?
 *   Centralising keeps the error shape + message consistent and prevents
 *   drift: a future refactor that splits visitor resolution and state
 *   check across two files could silently regress a guest to the write
 *   path. One helper = one bug class.
 *
 * Why 401 and not 403?
 *   401 reflects that the identity is INSUFFICIENT (cookie integrity
 *   proved, but no claim). 403 would imply "you are known but forbidden"
 *   which overstates the attestation. The client's claim modal keys off
 *   the 401 + `account_not_claimed` code.
 *
 * The transient-session branch returns 401 `session_missing` for the
 * same reason — a transient visitor row means Edge middleware was
 * bypassed, which is operationally invalid for Hire writes.
 */
export async function requireClaimedHireActor(): Promise<HireActorOutcome> {
  const visitor = await getOrCreateVisitor();

  // Transient fallback — Edge middleware did not run. See session.ts.
  if (visitor.id.startsWith("transient-") || visitor.nexId.startsWith("transient-")) {
    return {
      ok: false,
      code: "session_missing",
      message:
        "Session cookie missing or malformed. Refresh and try again; if this persists, your browser is blocking HttpOnly cookies.",
      status: 401,
    };
  }

  if (!isClaimed(visitor.state)) {
    return {
      ok: false,
      code: "account_not_claimed",
      message:
        "You need to claim your NEX account (choose a display name and slug) before you can send or accept a Hire request. Claiming is free — tap your avatar to continue.",
      status: 401,
    };
  }

  return { ok: true, visitor };
}

/**
 * Convenience — translate a `HireActorFailure` into a `NextResponse`.
 * Keeps route handlers short and uniform.
 */
export function respondHireActorFailure(failure: HireActorFailure): Response {
  return NextResponse.json(
    { error: failure.code, message: failure.message },
    { status: failure.status },
  );
}
