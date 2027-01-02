/**
 * GET/PUT /api/profile/social-preferences
 *
 * Mirrors the per-intent rows that ProfileClient edits (enabled,
 * visible, activities, meeting, availability, freeTonight) into a
 * server-readable sidecar. The discovery → connect flow needs these
 * fields server-side to (a) refuse connection attempts for disabled
 * intents and (b) pick an opener whose tone matches the target user's
 * current preferences.
 *
 * Auth: session cookie via `getOrCreateVisitor()`. A caller can only
 * read/write their OWN preferences here — there is no `userId` in the
 * URL. Cross-user reads for the connect flow happen inside
 * `/api/socials/connect`, which calls `readIntentRow(targetUserId, …)`
 * directly.
 */

import { NextResponse } from "next/server";
import { getOrCreateVisitor } from "@/lib/session/session";
import { allow } from "@/lib/ratelimit";
import { checkSameOrigin } from "@/lib/security/same-origin";
import {
  readPreferences,
  writePreferences,
  sanitisePreferencesInput,
} from "@/lib/socials/preferences";

export async function GET() {
  const me = await getOrCreateVisitor();
  if (!allow(`socials-prefs-get:${me.id}`, 60, 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const prefs = await readPreferences(me.id);
  return NextResponse.json({ preferences: prefs });
}

export async function PUT(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: "forbidden_origin", reason: origin.reason },
      { status: 403 },
    );
  }

  const me = await getOrCreateVisitor();
  if (!allow(`socials-prefs-put:${me.id}`, 30, 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  // `sanitisePreferencesInput` is tolerant — missing rows fall back to
  // defaults. A partial PUT overwrites the full preferences object;
  // callers (ProfileClient) always send the complete state.
  const clean = sanitisePreferencesInput(json);
  const saved = await writePreferences(me.id, clean);
  return NextResponse.json({ preferences: saved });
}
