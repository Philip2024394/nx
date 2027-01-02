// NEX Socials — invariant tests for the sealed type layer.
//
// Sealed 2027-01-02. These tests encode doctrine that must not drift
// silently as the surface evolves:
//
//   1. Every INTENT_DEFAULT_ACTIVITIES entry must be a member of
//      FIRST_MEETING_ACTIVITIES — no typos, no orphan codes.
//   2. The sealed safety rule: private-venue codes (anything with
//      "private_", "home", or "massage" in the name) MUST NEVER
//      appear in INTENT_DEFAULT_ACTIVITIES.
//   3. Every mock profile's first_meeting entries must be in the
//      canonical FIRST_MEETING_ACTIVITIES tuple.
//   4. Every mock profile's social_intents entries must be in the
//      canonical SOCIAL_INTENTS tuple.
//   5. Every intent must have an INTENT_LABEL and INTENT_TAGLINE.
//   6. Every activity must have an ACTIVITY_LABEL.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  SOCIAL_INTENTS,
  INTENT_LABEL,
  INTENT_TAGLINE,
  INTENT_DEFAULT_ACTIVITIES,
  FIRST_MEETING_ACTIVITIES,
  ACTIVITY_LABEL,
} from "./_types.ts";
import { MOCK_SOCIAL_PROFILES } from "./_mock_profiles.ts";

const ACTIVITY_SET = new Set<string>(FIRST_MEETING_ACTIVITIES);
const INTENT_SET   = new Set<string>(SOCIAL_INTENTS);

test("every INTENT_DEFAULT_ACTIVITIES entry is a canonical first-meeting activity", () => {
  for (const intent of SOCIAL_INTENTS) {
    for (const act of INTENT_DEFAULT_ACTIVITIES[intent]) {
      assert.ok(
        ACTIVITY_SET.has(act),
        `INTENT_DEFAULT_ACTIVITIES[${intent}] contains '${act}' which is NOT in FIRST_MEETING_ACTIVITIES`,
      );
    }
  }
});

test("INTENT_DEFAULT_ACTIVITIES never includes private-venue codes (sealed safety rule)", () => {
  // The sealed doctrine (project_nex_social_vision_2027-01-02):
  // private homes and private massages are OPT-IN only, never the
  // default first-meeting option. Encoded by omission today; this
  // test catches accidental re-introduction.
  const PRIVATE_SUBSTRINGS = ["private_", "home", "massage"];
  for (const intent of SOCIAL_INTENTS) {
    for (const act of INTENT_DEFAULT_ACTIVITIES[intent]) {
      for (const bad of PRIVATE_SUBSTRINGS) {
        assert.ok(
          !act.toLowerCase().includes(bad),
          `INTENT_DEFAULT_ACTIVITIES[${intent}] contains '${act}' which matches forbidden substring '${bad}'`,
        );
      }
    }
  }
});

test("every SOCIAL_INTENTS member has a label and a tagline", () => {
  for (const intent of SOCIAL_INTENTS) {
    assert.equal(typeof INTENT_LABEL[intent], "string", `no label for ${intent}`);
    assert.ok(INTENT_LABEL[intent].length > 0, `empty label for ${intent}`);
    assert.equal(typeof INTENT_TAGLINE[intent], "string", `no tagline for ${intent}`);
    assert.ok(INTENT_TAGLINE[intent].length > 0, `empty tagline for ${intent}`);
  }
});

test("every FIRST_MEETING_ACTIVITIES member has an ACTIVITY_LABEL", () => {
  for (const act of FIRST_MEETING_ACTIVITIES) {
    assert.equal(typeof ACTIVITY_LABEL[act], "string", `no label for activity ${act}`);
    assert.ok(ACTIVITY_LABEL[act].length > 0, `empty label for activity ${act}`);
  }
});

test("MOCK_SOCIAL_PROFILES respect the canonical enum boundaries", () => {
  assert.ok(
    MOCK_SOCIAL_PROFILES.length > 0,
    "MOCK_SOCIAL_PROFILES must have at least one profile for v1 seeding",
  );
  for (const p of MOCK_SOCIAL_PROFILES) {
    for (const intent of p.social_intents) {
      assert.ok(
        INTENT_SET.has(intent),
        `profile ${p.id} has unknown social_intent '${intent}'`,
      );
    }
    for (const act of p.first_meeting) {
      assert.ok(
        ACTIVITY_SET.has(act),
        `profile ${p.id} has unknown first_meeting activity '${act}'`,
      );
    }
    assert.ok(p.id.length > 0,         `profile has empty id`);
    assert.ok(p.first_name.length > 0, `profile ${p.id} has empty first_name`);
    assert.ok(p.city.length > 0,       `profile ${p.id} has empty city`);
    assert.ok(p.photo_url.length > 0,  `profile ${p.id} has empty photo_url`);
  }
});

test("MOCK_SOCIAL_PROFILES ids are unique", () => {
  const ids = new Set<string>();
  for (const p of MOCK_SOCIAL_PROFILES) {
    assert.ok(!ids.has(p.id), `duplicate profile id '${p.id}'`);
    ids.add(p.id);
  }
});
