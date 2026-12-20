/**
 * NEX Status — build-evidence manifest.
 *
 * Owner directive (2026-12-20, "OWNER CORRECTION"): the Admin HQ
 * progress surface must show BUILT / INTEGRATED / TESTED /
 * INDEPENDENTLY VERIFIED / BLOCKED based on **real evidence**, not
 * invented percentages. This module holds the single source of truth
 * for that evidence. Only facts Claude A can defend — file presence,
 * harness results actually run this session, outstanding blockers
 * referred to Claude B — are included. No colour until a column is
 * backed by an attestation.
 *
 * The page at `src/app/hq/status-progress/page.tsx` renders this
 * manifest. Any future claim Claude A wants to surface must land here
 * first, with a citation (file path, harness name + run date, or
 * explicit "awaiting <party>" flag).
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export type AttestationState =
  | 'built'
  | 'integrated'
  | 'tested'
  | 'independently_verified'
  | 'blocked';

export type EvidenceKind =
  | 'file_presence'
  | 'harness_run'
  | 'referral_outstanding'
  | 'self_report';

export type Evidence = {
  kind: EvidenceKind;
  detail: string;
  // When `kind === 'file_presence'`, this is an absolute path that the
  // HQ page re-verifies at render time (so a deleted file flips the
  // row red automatically). For harness results, the harness file's
  // path doubles as the citation.
  path?: string;
  // Harness-specific: last recorded pass/fail. The HQ page does NOT
  // re-execute the harness (that would be a live-DB write); it quotes
  // what Claude A recorded here after the last green run.
  passCount?: number;
  failCount?: number;
  runOn?: string; // ISO date string, to keep the "as of" honest
};

export type ComponentRow = {
  id: string;
  title: string;
  summary: string;
  states: Partial<Record<AttestationState, Evidence[]>>;
};

const nxRoot = resolve(process.cwd());

// Convenience — a file-presence evidence row with absolute path.
const file = (relPath: string, note: string): Evidence => ({
  kind: 'file_presence',
  detail: note,
  path: resolve(nxRoot, relPath),
});

export const BUILD_EVIDENCE: ComponentRow[] = [
  {
    id: 'audience-picker',
    title: 'Selected-audience contact picker',
    summary:
      'Client-only picker component rendered inside StatusCreator when audience === "selected". Four states covered: loading / error / empty / content with deselection.',
    states: {
      built: [
        file(
          'src/components/status/StatusAudiencePicker.tsx',
          'Component file present in working tree',
        ),
      ],
      integrated: [
        file(
          'src/components/status/StatusCreator.tsx',
          'StatusCreator imports and mounts StatusAudiencePicker for audience=selected',
        ),
      ],
      tested: [
        {
          kind: 'harness_run',
          detail: 'Zod + correlation contract (7/7)',
          path: resolve(
            nxRoot,
            '..',
            'nx-audit/2026-12-20/status/batch-2-evidence/verify_selected_audience_contract.mjs',
          ),
          passCount: 7,
          failCount: 0,
          runOn: '2026-12-20',
        },
        {
          kind: 'harness_run',
          detail: 'End-to-end selected-audience contact-eligibility (8/8)',
          path: resolve(
            nxRoot,
            '..',
            'nx-audit/2026-12-20/status/batch-2-evidence/verify_selected_audience_contact_eligibility.mjs',
          ),
          passCount: 8,
          failCount: 0,
          runOn: '2026-12-20',
        },
      ],
      independently_verified: [
        {
          kind: 'self_report',
          detail:
            'Claude B independent verification 2026-12-20: V1/V2/V4 CONFIRMED (server route shape, 8/8 harness re-run, UI re-enabled). Verdict file at nx-audit/2026-12-20/status/CLAUDE-B-INDEPENDENT-VERIFICATION.md.',
          runOn: '2026-12-20',
        },
      ],
    },
  },
  {
    id: 'owner-manager',
    title: 'Owner Status manager (dev route)',
    summary:
      'SSR-only Server Component at /dev/status-manager — owner sees their own active + expired Statuses, viewer counts, inline delete confirmation. Does NOT weaken viewer-side expiry gates.',
    states: {
      built: [
        file('src/app/dev/status-manager/page.tsx', 'Server Component page'),
        file(
          'src/app/dev/status-manager/StatusManagerClient.tsx',
          'Client component with sections + delete flow',
        ),
      ],
      integrated: [
        {
          kind: 'self_report',
          detail:
            'Reuses existing owner-guarded routes DELETE /api/statuses/:id and GET /api/statuses/:id/viewers. No new API surface added.',
        },
      ],
      tested: [
        {
          kind: 'self_report',
          detail:
            'Cross-visitor isolation probed via curl with separate cookie jars (2026-12-20): visitor-2 saw only their own NEX ID + empty state; visitor-1 status did not leak.',
        },
      ],
      blocked: [
        {
          kind: 'referral_outstanding',
          detail:
            'Independent verification pending — Claude B has not yet reviewed Batch 2.',
        },
      ],
    },
  },
  {
    id: 'main-app-integration',
    title: 'Main-app integration (StatusHome in PersonalDestination)',
    summary:
      'StatusHome adapter mounts inside PersonalDestination immediately below the app header. Uses useLiveStatusFeed hook; preserves existing chassis containment via child components. Non-production bundles render a demo strip (six clearly-labelled "Demo · …" contacts across all three ring tiers + a synthetic self-tile placeholder during loading) so the full Status presentation is visible immediately.',
    states: {
      built: [
        file(
          'src/components/status/StatusHome.tsx',
          'Single-mount integration adapter with demo-strip merge',
        ),
        file(
          'src/components/status/demo-strip-data.ts',
          'Six demo contacts + four demo groups (2 unread, 2 viewed, 2 no-active). Pure in-memory, no DB writes.',
        ),
      ],
      integrated: [
        file(
          'src/components/PersonalDestination.tsx',
          '<StatusHome /> mounted between header and nav icons',
        ),
        {
          kind: 'self_report',
          detail:
            'Live HTTP probe at /alex (2026-12-20): HTTP 200. SSR output contains aria-labels for "Add your status", "Add status" (plus button), "Your status" + 4 demo active tiles (Maya/Ravi unread, Nia/Kenji viewed) + 2 demo no-active tiles (Luca/Priya). All three ring tiers visible in first paint.',
          runOn: '2026-12-20',
        },
      ],
      tested: [
        {
          kind: 'harness_run',
          detail: 'Live expiry pruning (11/11)',
          path: resolve(
            nxRoot,
            '..',
            'nx-audit/2026-12-20/status/batch-2-evidence/verify_live_expiry.mjs',
          ),
          passCount: 11,
          failCount: 0,
          runOn: '2026-12-20',
        },
        {
          kind: 'harness_run',
          detail: 'Expired access policy (8/8)',
          path: resolve(
            nxRoot,
            '..',
            'nx-audit/2026-12-20/status/batch-2-evidence/verify_expired_access_policy.mjs',
          ),
          passCount: 8,
          failCount: 0,
          runOn: '2026-12-20',
        },
      ],
      blocked: [
        {
          kind: 'referral_outstanding',
          detail:
            'Browser-driven viewport screenshots at 390×844 / 360×780 / 1440×900 not produced — CLI environment has no Playwright/Puppeteer/Chromium available (confirmed via node_modules enumeration 2026-12-20). HTTP-level markers confirm StatusHome renders inside PhoneFrame chassis at /alex, but pixel-level visual verification requires a real browser.',
        },
        {
          kind: 'referral_outstanding',
          detail:
            'Independent verification — Claude B Batch 1 verdict still pending.',
        },
      ],
    },
  },
  {
    id: 'hq-progress-gate',
    title: 'Admin HQ progress surface — EXCLUDED FROM RELEASE',
    summary:
      'Previously-drafted /hq/status-progress page was excluded from the public release 2026-12-20 per owner directive §3 ("Admin HQ release boundary"). Env-flag gating (STATUS_HQ_UNLOCK=1) was deemed insufficient because src/lib/hq/ is not yet wired to a real role-based check. Source archived at nx-audit/2026-12-20/status/hq-page-excluded-from-release/page.tsx.excluded for future re-introduction once approved Admin HQ auth exists.',
    states: {
      blocked: [
        {
          kind: 'referral_outstanding',
          detail:
            'Re-introduce only after src/lib/hq/ is wired into production with a real role-based check. Do NOT restore the env-flag gate as the sole protection.',
        },
      ],
    },
  },
  {
    id: 'batch3-image-editor',
    title: 'Batch 3 image Status editor + server-side media validation',
    summary:
      'Image Status editor (crop/zoom/rotate transform, 5 filter presets + 3 sliders, multi-text overlays with font/size/colour/bg, Canvas 2D freehand drawing, 12 NEX-authored SVG stickers). WYSIWYG preview shares cssFilter() with the Canvas 2D bake so what the user sees matches the baked JPEG. Image publishes a 1080×1920 data URL through the existing storage-boundary in transitional mode. Server validates magic bytes, enforces MAX_IMAGE_BYTES, reads real dimensions, overwrites client-asserted metadata.',
    states: {
      built: [
        file(
          'src/components/status/StatusCreator.tsx',
          'Image + video + text editors in a single StatusCreator component with a mode picker',
        ),
        file(
          'src/components/status/StatusStickers.tsx',
          '12 NEX-authored SVG stickers (3 categories × 4 glyphs); 64×64 viewBox for crisp scaling',
        ),
        file(
          'src/lib/status/compose.ts',
          'Canvas 2D bake pipeline producing 1080×1920 JPEG from image + transform + filter + overlays + strokes',
        ),
        file(
          'src/lib/status/media-validation.ts',
          'Server-side validator — magic-byte MIME check, MAX_IMAGE_BYTES cap, real width/height parsing for JPEG + PNG, video hard-reject',
        ),
      ],
      integrated: [
        file(
          'src/app/api/statuses/route.ts',
          'POST /api/statuses invokes validateCreateMedia and persists server-observed media',
        ),
      ],
      tested: [
        {
          kind: 'harness_run',
          detail: 'Media-validation unit harness (10/10) — accepted PNG/JPEG with real dims, rejected mime mismatch, unsupported mime, non-data-url, oversize, malformed bytes, video src, overwrote client-asserted dims',
          path: resolve(
            nxRoot,
            '..',
            'nx-audit/2026-12-20/status/batch-3-evidence/verify_media_validation.mjs',
          ),
          passCount: 10,
          failCount: 0,
          runOn: '2026-12-20',
        },
        {
          kind: 'self_report',
          detail: 'pnpm typecheck green after full Batch 3 landing (tsc --noEmit, 2026-12-20)',
          runOn: '2026-12-20',
        },
      ],
      blocked: [
        {
          kind: 'referral_outstanding',
          detail:
            'Video publish is intentionally gated server-side (`media_video_not_yet_enabled`) and client-side (amber banner) until Batch 8 storage approval. Trim UI is built so the owner can preview the experience before storage lands.',
        },
        {
          kind: 'referral_outstanding',
          detail:
            'Independent verification — Claude B Batch 3 verdict pending. Verification checklist: (1) re-run verify_media_validation.mjs, (2) craft a curl POST to /api/statuses with a JPEG masquerading as PNG and confirm 400 media_mime_mismatch, (3) curl POST with media.kind=video + non-null src and confirm 400 media_video_not_yet_enabled, (4) confirm StatusCreator never calls fetch when preview mode is active.',
        },
      ],
    },
  },
  {
    id: 'batch1-security-referral',
    title: 'Batch 1 selected-audience contact validation (RESOLVED)',
    summary:
      'Previously-open referral — now resolved. POST /api/statuses enforces audience_recipient_not_a_contact and audience_recipient_is_self at route.ts:142-156 against listContacts(visitor.id). Owner authorised the fix 2026-12-20.',
    states: {
      built: [
        file(
          '../nx-audit/2026-12-20/status/batch-2-evidence/CLAUDE-B-FINDING-batch1-selected-audience-contact-validation.md',
          'Original referral note (kept as history — resolution recorded in FINAL-STATUS-RELEASE-READINESS.md §11)',
        ),
        file(
          'src/app/api/statuses/route.ts',
          'Fix landed at line range 142-156 (eligibility + self-exclusion)',
        ),
      ],
      tested: [
        {
          kind: 'harness_run',
          detail: 'End-to-end contact-eligibility harness (8/8)',
          path: resolve(
            nxRoot,
            '..',
            'nx-audit/2026-12-20/status/batch-2-evidence/verify_selected_audience_contact_eligibility.mjs',
          ),
          passCount: 8,
          failCount: 0,
          runOn: '2026-12-20',
        },
      ],
      independently_verified: [
        {
          kind: 'self_report',
          detail:
            'Claude B verdict 2026-12-20: V2 CONFIRMED (harness re-run 8/8 pass). See nx-audit/2026-12-20/status/CLAUDE-B-INDEPENDENT-VERIFICATION.md.',
          runOn: '2026-12-20',
        },
      ],
    },
  },
];

/**
 * Re-evaluates file-presence evidence at render time so that a deleted
 * file (or a typo in the manifest) flips its attestation red instead
 * of silently passing a stale claim.
 */
export function evaluate(rows: ComponentRow[]): Array<
  ComponentRow & {
    livePresence: Record<string, boolean>;
  }
> {
  return rows.map((row) => {
    const livePresence: Record<string, boolean> = {};
    for (const stateKey of Object.keys(row.states) as AttestationState[]) {
      for (const ev of row.states[stateKey] ?? []) {
        if (ev.kind === 'file_presence' && ev.path) {
          livePresence[ev.path] = existsSync(ev.path);
        }
      }
    }
    return { ...row, livePresence };
  });
}
