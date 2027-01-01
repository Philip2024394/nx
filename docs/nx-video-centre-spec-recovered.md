# NEX Video Centre — Recovered Capability Specification

**Source (read-only):** `C:/Users/Victus/nexapp`
(canonical NEX repo, remote `https://github.com/Philip2024394/nexapp.git`)

**Destination (native rebuild):** `D:/nx`
(canonical NX app, remote `Philip2024394/nx.git`)

**Recovery date:** 2026-12-31

**Posture:** Read-only inspection of nexapp per owner directive 2026-12-31
(Path 3 — recover spec from nexapp, reconcile against NX, recreate natively,
Claude B verifies). **No source code copied.** No edits in nexapp. All
citations are `path:line` references into the nexapp tree so the native
NX rebuild can measure itself against the proven contract.

**Scope note on honesty.** Not every nexapp file in `src/lib/nex-native/calls/`
and `src/lib/nex-calling/` was read exhaustively in this pass. Sections
marked **[needs deeper read]** cite the file but not individual line
behaviours — these are owner-flagged gaps that must be closed by direct
read before any NX implementation commits that touch them. The surface
map, calls-chrome primitives, control-bar contract, add-to-call modal,
incoming-call hub, peer-call engine entry points, honesty tests, and the
invite-service public surface are grounded in direct reads.

---

## 1. Surface map

| Path | Role | Access | Notes |
|---|---|---|---|
| `src/app/nex-native/call-centre/page.tsx` + `_client.tsx:63` | Pre-auth decision hub · 3 tiles (Voice / Video / Camera) | Guest-accessible | Comment at `_client.tsx:56-62`: Voice + Video route to GUEST-ACCESSIBLE surfaces; signed-in multi-party WebRTC lives at `/call/g/[sessionId]` reached from in-chat AddToCall |
| `src/app/nex-native/call/preview/page.tsx` | **DEV-ONLY** design-review surface | `NODE_ENV !== 'production'` OR `NEX_DEV_ROUTES=1` | Dev ribbon mandatory; `preview-honesty.test.ts:34-82` locks the gate pattern |
| `src/app/nex-native/call/preview/_control-bar-shell.tsx` | Control-bar wrapper for preview (local-state only) | Direct-URL only | `preview-honesty.test.ts:108-116` locks: toggles are visual flips, no engine attached |
| `src/app/nex-native/call/preview/_add-row-client.tsx` | "Add row" picker inside preview | Dev-only | [needs deeper read] |
| `src/app/nex-native/call/preview/_live-call-client.tsx` | Preview live-call client (dev) | Dev-only | [needs deeper read] |
| `src/app/nex-native/call/voice-preview/page.tsx` | Voice-only preview | Dev-only | `voice-preview-honesty.test.ts` locks parallel contract |
| `src/app/nex-native/call/dial/_dial-pad-client.tsx` + `page.tsx` | Dial-pad entry | [access TBC] | Planned per agent summary; [needs deeper read] |
| `src/app/nex-native/free-chat/call/page.tsx` + `_live-call-client.tsx:104` | **LIVE** 1:1 voice-call surface (public, sealed Phase 1) | Guest-accessible | Composes sealed `PeerCall` engine + Ireland UI + inviteToGroupCallAction; `_live-call-client.tsx:5-23` is the authoritative scope statement |
| `src/app/nex-native/free-chat/call/_controls-client.tsx` | In-call controls (mute/speaker/add) | In-call | [needs deeper read] |
| `src/app/nex-native/free-chat/call/_end-client.tsx` | Post-call end screen | Post-call | [needs deeper read] |
| `src/app/nex-native/free-chat/_call-center-drawer-client.tsx` | In-chat drawer entry | In free-chat | [needs deeper read] |
| `src/app/nex-native/chat/peer/[accountId]/_call-launcher.tsx` | 1:1 call launcher button bound to a peer | Signed-in in-chat | Owns call lifecycle for peer chat |
| `src/app/nex-native/chat/peer/[accountId]/_add-to-call-modal.tsx:39` | **Add participant to live call** picker | Over active call overlay | Props: `currentPeerAccountId`, `currentPeerDisplayName`, `mediaType`, `onInvited(sessionId, inviteeDisplayName)`, `onClose`; media-type tint blue=video, green=audio (`:78-79`); Esc closes (`:53-59`); hangs up 1:1 + routes to `/call/g/{sessionId}` on success (`:16-19`) |
| `src/app/nex-native/_incoming-call-hub.tsx:54` | **Global incoming-call ring overlay** | Mounted in every nex-native page via layout | Bridge 86; subscribes `nex:calls:in:{account_id}`; Accept deep-links `?accept_call=<callId>` to peer chat; `RING_TIMEOUT_MS = 45_000` (`:33`); does NOT own the RTCPeerConnection (`:14-16`) |
| `src/app/nex-native/_incoming-group-call-hub.tsx` | Incoming group-call overlay | Global | [needs deeper read — agent summary flagged "stub not wired"] |

### Live multi-party route (not direct-reachable from Call Centre)

`/nex-native/call/g/[sessionId]` — referenced from `_client.tsx:60-61` and
`_add-to-call-modal.tsx:18-19` as the destination after a group invite is
accepted. **[needs deeper read — route file not yet inspected in this pass]**

---

## 2. Capability inventory

### 2.1 Launch 1:1 voice call (LIVE Phase 1)

- **Entry:** Call Centre Voice tile (`_client.tsx:65-71`) → `/nex-native/free-chat/call`
- **Client composition:** `LiveCallClient` (`free-chat/call/_live-call-client.tsx:104`)
- **Engine:** `PeerCall` class (`src/lib/nex-native/calls/peer-call.ts`)
- **State machine:** `idle → dialing → connecting → connected → ended → idle` (`peer-call.ts:33-39`); mirrored by UI label map (`_live-call-client.tsx:64-71`)
- **End reasons (canonical):** `hangup · declined · unanswered · peer-hangup · peer-declined · error` (`peer-call.ts:41-47`)
- **ICE:** three public STUN servers for redundancy — Google ×2, Cloudflare (`peer-call.ts:68-72`)
- **Timings:** ring timeout `45_000ms`, idle after end `2_000ms` (`peer-call.ts:74-75`)
- **Signalling:** Supabase Realtime via `openSignallingChannel` with four message kinds — Ring, SdpOffer, SdpAnswer, Ice, Bye (`peer-call.ts:22-30`)
- **Handlers surface:** `onStateChange, onIncoming, onRemoteStream, onLocalStream?, onMediaKindChange?, onEnded, onError?` (`peer-call.ts:51-64`)
- **Honesty invariants in UI:** `_live-call-client.tsx:20-23`
  - Phase 1 caller-side only; callee uses peer-chat incoming inbox
  - Speaker is best-effort `setSinkId` with honest toast fallback
  - Record stays **UI-only** (consent modal + local state, NO storage wiring)

### 2.2 Launch 1:1 video call

- **Current state per `peer-call.ts:16-18`:** "Video is intentionally OUT of scope for B68 — same class will be extended in B69 to negotiate video tracks. Everything else (ring timeout, ICE queueing, connection-state teardown) is voice-ready."
- **Call Centre Video tile** (`_client.tsx:73-79`) → `/nex-native/call/preview` (dev-gated design surface, not production live video)
- **Status per agent summary:** Phase 2 Slice 3 IN-FLIGHT — video fallback + quality reporting ready; group video live via preview dev route only. **[needs direct confirmation read]**

### 2.3 Launch group call

- **Entry (legitimate path):** from inside a 1:1 call via `AddToCallModal` → `inviteToGroupCallAction` (`_add-to-call-modal.tsx:10,61-76`)
- **Service:** `src/lib/nex-native/calls/invite-service.ts` (read; see §2.4)
- **Group engine:** `src/lib/nex-native/calls/group-call-engine.ts` **[needs deeper read]**
- **Group service:** `src/lib/nex-native/calls/group-call-service.ts` **[needs deeper read]**
- **Group peer:** `src/lib/nex-native/calls/group-peer.ts` **[needs deeper read]**
- **Session cap:** 4 participants (per agent summary; enforced by DB trigger) — **[needs direct migration read to confirm]**
- **Destination route:** `/nex-native/call/g/{sessionId}` (`_add-to-call-modal.tsx:18`)

### 2.4 Invite-to-call (add participant) — service contract

File: `src/lib/nex-native/calls/invite-service.ts` (lines 1-120 read)

- **Purpose** (`:7-10`): create session (if absent) + insert participant + drop `call_invite` message into peer conversation
- **Idempotency** (`:13-14`): retries don't double-invite the same person on the same session
- **Pre-migration fallback** (`:15-18`): if `attachment_type` CHECK doesn't include `'call_invite'`, returns `{ ok: false, skipped: "attachment_type_not_available" }` — never ships a session without an invite trail
- **Rate limiting** (`:19-20`): sealed `chat_message` ring per-sender; uses `accountRateLimitKey`, `isSecurityRateLimitError`, `recordIfAllowed` from `../security-rate-limit` (`:24-28`)
- **Routing** (`:29-36`): invite + decline messages go through FREEZE-guarded `sendPeerMessage` via `sendCallInviteNotice` / `sendCallStatusNotice` from `../peer-message-service`
- **Country enum** (`:45`): `"ireland" | "indonesia" | "worldwide" | "global"` — sealed shared enum with `nex_incident` and `nex_group_call_session`
- **Country mapping** (`:52-58`): `iso2ToCallCountry(iso2)` — unknown or NULL → `"worldwide"` (principle #3)
- **Cross-country decision** (`:86-94`): `isCrossCountry(host, joiner)` — same-country ⇒ false; `worldwide` or `global` on either side ⇒ false (compatible with everything, protects principle #3)
- **Error codes** (`:96-115`): `invalid_self · invalid_invitee · invalid_media_type · self_invite · rate_limited · session_create_failed · participant_insert_failed · conversation_create_failed · message_insert_failed · attachment_type_not_available`
- **Input shape** (`:117-120+`): `selfAccountId, inviteeAccountId, mediaType: "audio" | "video"` — **[needs continued read from :120 onwards for sessionId argument + output shape]**

### 2.5 Incoming call ring (Global, Bridge 86)

File: `src/app/nex-native/_incoming-call-hub.tsx:54`

- **Mount point** (`:5-6`): global, mounted from `layout.tsx` so active on every nex-native page
- **Inbox** (`:8-11`): subscribes `nex:calls:in:{account_id}`; shows fixed-position overlay with Accept + Decline
- **Accept flow** (`:11-12`): deep-links to peer chat page with `?accept_call=<callId>` — PeerCall auto-accepts on mount
- **Scope** (`:14-16`): hub is notification + deep-link layer only; does NOT own the RTCPeerConnection
- **Ringtone** (`:25`): `createRingtone, type Ringtone` from `src/lib/nex-native/calls/ringtone`
- **Timeout** (`:33`): `RING_TIMEOUT_MS = 45_000`
- **Stale-ring guard** (`:67-68`): discard rings older than `RING_TIMEOUT_MS` (catches broadcast redelivery on reconnect)
- **Dedup** (`:69-71`): ignore rings for a call already shown
- **Disabled prop** (`:38-42`): skip subscription when session unresolved
- **Vault presentation gate** (`:26-31`): display label gates on vault state so a locked Vault never reveals a vaulted peer is calling — **transport is not modified**, only the label
- **Palette** (`:44-52`): `bg #050f1e, panel, accent #00AFFF, green #16D66B, red #FF3355` — distinct from Call Centre's Ireland palette

### 2.6 Add-to-call modal (over active call)

File: `src/app/nex-native/chat/peer/[accountId]/_add-to-call-modal.tsx:39`

- **Props contract** (`:12-21`):
  - `currentPeerAccountId: string`
  - `currentPeerDisplayName: string`
  - `mediaType: "audio" | "video"`
  - `onInvited: (sessionId: string, inviteeDisplayName: string) => void`
  - `onClose: () => void`
- **Contact source** (`:9,47`): `listContactsForAddAction(currentPeerAccountId)` — viewer's accepted friends minus current peer
- **Server action** (`:10,65-69`): `inviteToGroupCallAction({ currentPeerAccountId, inviteeAccountId, mediaType })`
- **Success shape** (`:70-76`): `{ ok: true, sessionId, inviteeDisplayName }` → fires `onInvited`
- **Failure shape** (`:70-74`): `{ ok: false, reason }` → surface via `err` state
- **UX** (`:53-59,86-100`): Esc closes; backdrop blur 10px; z-index 1100; bottom-anchored card max-width 460 max-height 80dvh
- **Media-type tint** (`:78-79`): video → blue `#3B82F6`; audio → green `#22C55E`
- **Busy guard** (`:62`): only one invite in flight

### 2.7 Mute / Camera toggles (wired on live engine)

- **Control bar contract** (`call-control-bar.tsx:55-60+`): props `muted, cameraOff, onToggleMute?, onToggleCamera?, onEndCall?`
- **Wired behaviour** (`call-control-bar.tsx:14-18`): Mute → `PeerCall.setMuted()`; Camera → `group-call-client.setCameraOff()`; End Call → PeerCall teardown + group-call `onEnd`
- **Preview parity guard** (`preview-honesty.test.ts:108-116`): preview mute/camera are **visual flips only** — doctrine comment `"visual flip only · no engine attached in the preview"` must stay in `_control-bar-shell.tsx`; test fails if `engineRef` or engine-bound setter patterns appear

### 2.8 Connection quality (resilient signalling)

- **Chrome:** `src/lib/nex-native/calls-chrome/connection-footer.tsx` — renders a quality label or **"Measuring…"** when `quality={null}` (contract locked by `preview-honesty.test.ts:95-98`)
- **Hook:** `src/lib/nex-native/calls-chrome/connection-quality-hook.ts` **[needs deeper read]**
- **Quality labels** (`types.ts:43-47`): `"good" | "fair" | "poor" | "reconnecting"` — mirrors WebRTC reporting states from sealed peer-call engine
- **Session status** (`types.ts:50-54`): `"connecting" | "connected" | "reconnecting" | "ended"`
- **Lib:** `src/lib/nex-calling/measurement.ts` + `resilient-signal.ts` + `gate.ts` + `signalling.ts` (+ tests) **[needs deeper read]**

### 2.9 Ringtone

- **File:** `src/lib/nex-native/calls/ringtone.ts` — API `createRingtone`, type `Ringtone` (`_incoming-call-hub.tsx:25`)
- **[needs deeper read — lifecycle control, source asset, mute-on-accept semantics]**

### 2.10 Country gating + cross-country consent

Sealed owner principles (from `invite-service.ts:43-94`):

1. **Same-country calls work normally** — no consent (line :80-91 logic)
2. **Cross-country permitted with explicit consent** (owner directive 2026-11-08 round 25 Option C hybrid, line :43-45)
3. **Unknown or NULL `country_code` MUST NOT block** — treated as `worldwide`, never blocked (`:49-51, 83-85`)

Additional principles surfaced in agent inventory (not yet directly cited from code):

- **#6 No server-side recording** — peer-to-peer only
- **#7 Cross-country consent enforced server-side**, never client-advisory

**[needs direct cite from a comment or test for #6 and #7]**

### 2.11 Call log / history

- **File:** `src/lib/nex-native/call-log-service.ts` — **[needs deeper read]**
- **Server action:** `src/app/nex-native/calls/_log-call-action.ts` — **[needs deeper read]**

### 2.12 Call link (share-to-join)

- **File:** `src/lib/nex-native/call-link-service.ts` — **[needs deeper read]**

### 2.13 Roster authorization

- **File:** `src/lib/nex-native/calls/roster-authorization.ts` — **[needs deeper read]**
- **Test:** `src/lib/nex-native/calls/__tests__/roster-authorization.test.ts` — assertion summary not captured in this pass

### 2.14 Camera capture (Status post, not a call)

- **Entry:** Call Centre Camera tile (`_client.tsx:81-87`) → `/nex-native/status/create`
- **NOTE:** Not a call feature — belongs to Status/post flow. Flagged here so NX doesn't accidentally scope it into the call rebuild.

---

## 3. Calls-chrome primitives (MASTER chrome contract)

From `src/lib/nex-native/calls-chrome/types.ts:1-11`:

> *"Companion to the sealed chat-chrome pattern. This module is the MASTER chrome for NEX video + voice call surfaces · themes compose their call UI from these primitives and MUST NOT reimplement header / tile / control-bar / footer locally. Themes may skin colours / backgrounds / rim accent via props, never the structure."*

### 3.1 Participant tile — `calls-chrome/video-tile.tsx`

- **Participant shape** (`types.ts:22-39`):
  ```
  id: string          // React key + future mic-toggles
  name: string        // bottom-left badge
  imageUrl: string|null  // null → honest monogram fallback
  micOn: boolean      // drives 🎤 badge
  videoOn: boolean    // false → monogram, never frozen poster
  isSelf: boolean     // forces size "small" + badge "You"
  ```
- **Sizes** (`types.ts:18`): `"primary" | "medium" | "small"` — primary = large featured speaker, medium = side-by-side, small = self-view (bottom-right)
- **Honesty invariant:** no fabricated face when `imageUrl` is null; no frozen poster when `videoOn` is false — monogram only

### 3.2 Control bar — `calls-chrome/call-control-bar.tsx:10`

Seven buttons in sealed order:

```
Mute · Camera · [●END CALL● red+larger] · Audio · Chat · Participants · More
```

- **Wired** (`:14-18`): Mute, Camera, End Call
- **Coming later** (`:19-27`): Audio, Chat, Participants, More
- **Honesty rendering** (`:28-32`): not-wired buttons = same visual language + 60% opacity + `disabled` attribute + aria/title suffix `"· coming later"` so no icon lies about having a backing action
- **End Call palette** (`:44-50`): dark red `#C0392B` (not brighter `#E13A4A`) — sealed to read as "serious, high-stakes action", matches directory map pin palette

### 3.3 Video header — `calls-chrome/calls-video-header.tsx`

**[needs deeper read]** — likely renders session status, timer, peer name.

### 3.4 Connection footer — `calls-chrome/connection-footer.tsx`

- Accepts `quality: CallsConnectionQuality | null`
- When `null` → renders honest **"Measuring…"** placeholder (`preview-honesty.test.ts:95-98`)
- Never fabricates a label

### 3.5 Theme skin — `calls-chrome/types.ts:60-63`

```
themeAccent?: string
themeAccentSoft?: string
```

Themes override rim accent only (e.g. Pink Dream pink, Joker purple) — never the structure.

---

## 4. Data model

### Supabase tables (referenced in `invite-service.ts` and comments)

| Table | Role | Columns cited |
|---|---|---|
| `nex_group_call_session` | Group-call session row | `host_country` (from `invite-service.ts:44`); state transitions **[needs migration read]** |
| `nex_group_call_participant` | Session membership | Unique `(session, account, role)` or `(session, account, role, left_at)` for idempotent invite (agent summary — **[needs direct migration read]**); `joined_at` written ONLY by `confirmRoomJoin` after `RTCPeerConnection.connectionState === "connected"` (agent summary) |
| `nex_account_profile` | Caller country source | `country_code` ISO2 or NULL (`invite-service.ts:68-77`) |
| Chat `attachment_type` CHECK | Gates `call_invite` message | Pre-migration-306 returns `attachment_type_not_available` (`:15-18`) |
| `nex_incident` | Shared country enum | `invite-service.ts:43-45` |

### Realtime channels (cited)

| Channel | Purpose | Source |
|---|---|---|
| `nex:calls:in:{account_id}` | Incoming-call inbox | `_incoming-call-hub.tsx:8-10` |
| Signalling channel (name TBC) | 1:1 Ring/Sdp/Ice/Bye | `peer-call.ts:22-30` |
| `nex:group:{sessionId}` | Group presence (per agent summary) | **[needs direct cite]** |

### Migrations referenced but not yet read

- **133** — group-call session + invitation service (agent summary)
- **306** — `attachment_type` CHECK adds `'call_invite'` (`invite-service.ts:15-18`)
- **362** — `accepted_at` column (agent summary, planned)

**[direct reads of these migration files pending]**

---

## 5. Server actions & API routes

| Route / Action | File | Role | Deep-read? |
|---|---|---|---|
| `POST /api/nex-native/calls/confirm-room-join` | `src/app/api/nex-native/calls/confirm-room-join/route.ts` | Writes `joined_at` after RTCPeerConnection `connected` | **[needs deeper read]** |
| `POST /api/nex-native/calls/incoming-group` | `src/app/api/nex-native/calls/incoming-group/route.ts` | Incoming group-call fan-out | **[needs deeper read]** |
| `inviteToGroupCallAction` | `src/app/nex-native/chat/peer/[accountId]/_add-to-call-action.ts` | Wrapper around `invite-service.ts` from in-chat peer context | **[needs deeper read]** |
| `liveInviteToGroupCallAction` | `src/app/nex-native/free-chat/call/_live-add-to-call-action.ts` | Dev-impersonation-aware parallel wrapper (`_live-call-client.tsx:33-38`) | **[needs deeper read]** |
| `listContactsForAddAction` | `src/app/nex-native/chat/peer/[accountId]/_list-contacts-for-add-action.ts` | Returns `AddPickContact[]` for Add-to-call picker | **[needs deeper read]** |
| `_log-call-action.ts` | `src/app/nex-native/calls/_log-call-action.ts` | Call history write | **[needs deeper read]** |

---

## 6. Test-encoded behaviour contracts

### 6.1 Preview honesty (`preview-honesty.test.ts`) — read in full

Assertions that lock behaviour:

- **A** (`:34-44`): preview route must mount `data-nex-call-preview-dev-ribbon`, contain lowercase `"dev preview"` AND `"not a live call"`, with `role="status"`
- **A2** (`:48-82`): page body gates on `NODE_ENV !== 'production'` AND `NEX_DEV_ROUTES=1` override; gate appears BEFORE `MOCK_PARTICIPANTS[0]` pick; matches sealed `/dev/standard-experience-preview` pattern
- **B** (`:84-92`): Add-people button carries `aria-label="Add people · coming later"` + `title=` + `disabled` attribute (coming-later on enabled button = dark pattern)
- **C** (`:94-98`): `<ConnectionFooter quality={null}` so chrome renders "Measuring…"
- **D1** (`:100-106`): preview End Call routes to `/nex-native/calls` — no `leaveGroupCallAction`, `endGroupCallAction`, `peerCall`, `.hangup(`
- **D2** (`:108-117`): Mute + Camera toggles = `setMuted((v) => !v)` and `setCameraOff((v) => !v)` — doctrine comment "visual flip only" must remain; no `engineRef`
- **E** (`:119-149`): zero files under `src/app/nex-native` or `src/components` reference `href="/nex-native/call/preview"` — direct-URL only

### 6.2 Other tests — enumerated, not yet asserted

Files exist but assertions not captured line-by-line in this pass:

- `src/app/nex-native/call/voice-preview/__tests__/voice-preview-honesty.test.ts` — parallel voice-preview honesty
- `src/app/nex-native/chat/peer/[accountId]/__tests__/add-to-call-wiring.test.ts`
- `src/app/nex-native/chat/peer/[accountId]/__tests__/peer-call-quality.test.ts`
- `src/lib/nex-native/calls/__tests__/invite-service.test.ts`
- `.../invite-service-transactional-candidate.test.ts`
- `.../invite-service-v5-candidate.test.ts` (+ `.v5-candidate.w1-return-shape.test.ts`, `.wrapper-shape.test.ts`)
- `.../group-call-service-v5-candidate.test.ts`
- `.../group-call-join-v5-candidate.test.ts`
- `.../group-call-decline-lifecycle.test.ts`
- `.../roster-authorization.test.ts`
- `.../confirm-room-join.test.ts`
- `.../invite-freeze-guard-routing.test.ts`
- `.../send-cart-order-transactional-candidate.test.ts`
- `src/lib/nex-calling/__tests__/resilient-signal-architecture.test.ts`
- `src/lib/nex-calling/signalling.test.ts`, `measurement.test.ts`, `gate.test.ts`

**Any NX native rebuild that replicates a behaviour from §2 MUST also replicate the matching assertion from this list.** Deep-read pass required before implementation.

---

## 7. Honesty-posture catalogue

| Location | Honesty guard |
|---|---|
| `call/preview/page.tsx` | Dev ribbon `"DEV PREVIEW · not a live call"`, `role="status"`, R4 production gate (`preview-honesty.test.ts:34-82`) |
| `call/preview/_control-bar-shell.tsx` | "visual flip only · no engine attached" doctrine comment; test-enforced (`preview-honesty.test.ts:108-117`) |
| `call-control-bar.tsx:19-32` | Coming-later buttons: 60% opacity + `disabled` + `· coming later` suffix in aria-label + title |
| `connection-footer.tsx` | Null-quality → "Measuring…" (never fabricated) |
| `_live-call-client.tsx:5-23` | Scope-boundaries comment: caller-side only in Phase 1; speaker is best-effort with toast fallback; record is UI-only (no storage) |
| `peer-call.ts:16-18` | Video "intentionally OUT of scope for B68" — self-documented capability edge |
| `invite-service.ts:12-20` | Idempotent writes; pre-migration-306 returns `attachment_type_not_available` and does NOT create a session; rate-limited per-sender |
| `calls-chrome/types.ts:27-35` | Participant `imageUrl: null` → monogram (no fabricated face); `videoOn: false` → monogram (no frozen poster) |
| `_incoming-call-hub.tsx:14-16` | Hub is notification + deep-link layer only — does NOT own RTCPeerConnection |
| `_incoming-call-hub.tsx:26-31` | Vault presentation gate hides vaulted peer from display label; transport unchanged |

---

## 8. Unknowns & gaps

Owner-flagged deeper reads required before any NX implementation touching these:

1. **Full `invite-service.ts` from line 120 onwards** — return shape, session-create path, participant-insert idempotency key
2. **`peer-call.ts` from line 80 onwards** — ICE queueing, SDP handshake, teardown sequence, state transitions
3. **`group-call-engine.ts`, `group-call-service.ts`, `group-peer.ts`** — group-call lifecycle, join/leave/end semantics
4. **`signalling.ts` + `resilient-signal.ts` + `measurement.ts` + `gate.ts`** — channel naming, reconnect semantics, adaptive fallback thresholds
5. **`webrtc-client.ts`** — relationship to `peer-call.ts` (duplicate engine? Shared utilities?)
6. **`confirm-room-join.ts` + API route** — the exact rule for writing `joined_at`
7. **`roster-authorization.ts`** — authorization checks for who can be added to a session
8. **`call-log-service.ts` + `_log-call-action.ts`** — call history schema and write path
9. **`call-link-service.ts`** — shareable call-link semantics
10. **`ringtone.ts`** — lifecycle control, source asset, mute-on-accept behaviour
11. **`_incoming-group-call-hub.tsx`** — agent flagged "stub not wired"; direct read required
12. **`/nex-native/call/g/[sessionId]` route file** — the live group-call UI
13. **`_add-to-call-action.ts` server action** — exact return shape promised to the modal
14. **`liveInviteToGroupCallAction` wrapper** — the dev-impersonation delta
15. **Migration 133 / 306 / 362** — direct schema reads
16. **Every test assertion in §6.2** — needs line-by-line capture
17. **Owner principles #4, #5, #6, #7** — direct code/comment citation (not just agent-summary paraphrase)
18. **Call Centre free-chat drawer** (`free-chat/_call-center-drawer-client.tsx`) — in-chat entry UX
19. **In-call controls** (`free-chat/call/_controls-client.tsx`) — buttons + state wiring
20. **End-call screen** (`free-chat/call/_end-client.tsx`) — post-call affordances

---

## 9. NX reconciliation (preview — full table pending)

NX's current call surface is a single file: `src/components/CallCentre.tsx` (local-preview only — Voice mic meter, Video self-view, Camera snap). Comparison against the nexapp capability set:

| nexapp capability | NX today | Gap |
|---|---|---|
| Call Centre decision hub (3 tiles) | Present in spirit (3 tiles) but routes point to `onPick` sub-views, not routed pages | Needs route-level sub-surfaces for Voice/Video if we're going to split them like nexapp |
| LIVE 1:1 voice call | Absent — mic preview only | Full `PeerCall`-equivalent engine, signalling, ICE, state machine |
| LIVE 1:1 video call | Absent — camera self-view only | Video track negotiation on top of voice engine |
| Group call | Absent | Session model, invite service, participant table |
| Add-to-call modal | Absent | Contact picker + server-side friend resolution + invite action |
| Global incoming-call ring | Absent | Realtime inbox channel, fixed-position overlay, Accept/Decline, deep-link |
| Ringtone | Absent | Audio asset + play/stop lifecycle |
| Country gating | Absent (NX doesn't model country yet) | `country_code` on account profile OR skip-and-adopt-worldwide-default |
| Rate limiting | Absent for calls (chat has its own ring) | Reuse NX's existing security-rate-limit if present, else port shape |
| Mute / Camera / End Call wired | Present (local-preview only, no engine) | Wire against the new engine |
| Audio / Chat / Participants / More "coming later" | Absent (NX has no 7-button bar yet) | New control-bar primitive |
| Calls-chrome master primitives | Absent | `VideoTile`, `CallControlBar`, `ConnectionFooter`, `CallsVideoHeader` as new NX shared lib |
| Honesty tests (preview-honesty.test.ts shape) | Absent | New honesty-regression test suite for every "coming later" button |
| Supabase schema | Absent — NX canonical project is `yhjbhovxzjpfsdktqenb` (per memory 2026-12-26) | New migrations for session, participant, country_code, attachment_type `call_invite` |
| Realtime channels | Absent for calls | NX has Supabase Realtime via chat; new channels `nx:calls:in:{id}`, `nx:signal:{conversationId}`, `nx:group:{sessionId}` |
| TURN / STUN | Absent | Three public STUN entries is a safe starting point; TURN is a separate owner decision (cost + hosting) |
| Vault presentation gate | Partially — NX has Vault but no caller-label gating | Port the pattern: gate label, never transport |

**Full reconciliation table (every row from §2 vs NX source) will be produced after the §8 deeper reads complete.**

---

## 10. Next steps (not authorised, flagged for owner decision)

1. Complete §8 deeper reads to resolve "needs deeper read" markers.
2. Produce the full NX reconciliation (every capability → exists / missing / adapt).
3. **Owner decision point:** scope the NX native rebuild into waves (e.g. Wave A = calls-chrome primitives + 1:1 voice engine + signalling + incoming-ring; Wave B = add-to-call + group session; Wave C = video tracks + quality reporting; Wave D = country gating + call log + call link).
4. For each wave, define the acceptance-by-test contract from §6 that NX must pass before promotion.
5. Claude B independently verifies implementation against §6 test contracts (not the nexapp source) — per the owner's Path 3 directive.

**No NX `src/**` changes until the owner authorises a specific wave scope.**

---

## Appendix A — Files directly read in this recovery pass

- `src/app/nex-native/call-centre/_client.tsx` (lines 1-120)
- `src/app/nex-native/free-chat/call/_live-call-client.tsx` (lines 1-150)
- `src/app/nex-native/chat/peer/[accountId]/_add-to-call-modal.tsx` (lines 1-120)
- `src/app/nex-native/_incoming-call-hub.tsx` (lines 1-80)
- `src/app/nex-native/call/preview/__tests__/preview-honesty.test.ts` (full)
- `src/lib/nex-native/calls-chrome/types.ts` (full)
- `src/lib/nex-native/calls-chrome/call-control-bar.tsx` (lines 1-60)
- `src/lib/nex-native/calls/invite-service.ts` (lines 1-120)
- `src/lib/nex-native/calls/peer-call.ts` (lines 1-80)

## Appendix B — Files listed in nexapp but NOT read in this pass

See §8 "Unknowns & gaps" and the Scope block in the Posture section at top.

---

*This specification was produced on 2026-12-31 as the owner-authorised Step 1 of Path 3 (recover · reconcile · recreate · verify). No nexapp code was copied. No NX source files were modified. The document itself is the only artifact of this recovery step.*
