# Shop Basics preservation snapshot — 2026-12-29

**Scope:** Shop Basics parallel workstream only. Owner has sealed (2026-12-29)
that these files are a separately approved workstream and are NOT reverted
and NOT part of the Friends Chat M-1 preparation.

This snapshot preserves their exact state captured today so they can be
restored or audited independently of any other workstream.

## Authority

- Owner decision 2026-12-29: "Shop Basics files are NOT reverted. They are
  a separately approved parallel workstream. Preserve them in isolation,
  keep them OUT of any Friends Chat changes."
- M-1 implementation NOT authorised in this session. No source edits made.
- No migration files created or applied by this session.

## Scope — exactly 4 files

One tracked modification plus three untracked files.

### Tracked modification (captured in `tracked-modifications.patch`)

- `src/app/me/shop/page.tsx`

### Untracked additions (mirrored under `untracked/`)

- `src/app/api/shop/settings/route.ts`
- `src/app/me/shop/settings/page.tsx`
- `src/app/me/shop/settings/ShopSettingsForm.tsx`

Explicit non-targets (NOT captured here):
- `data/store.json` (out of scope)
- Any other modified or untracked file elsewhere in the tree
- Anything inside `.preservation/friends-chat-2026-12-29/` (not touched)

## Capture context

| Field | Value |
|---|---|
| Captured (UTC) | 2026-12-29T09:22:33Z |
| Branch | `feature/nx-link-page-stage-1-prep` |
| HEAD sha | `20f073b9adb07184f7c048bbbcbdd73d80ae6e0f` |
| Repo | `D:\nx` |

## Files in this snapshot

| File | Size | SHA-256 |
|---|---:|---|
| `branch-and-head.txt` | 121 | `c52618e1b9ca3ff566c83467cfd8fc2b7c4e938fd573c1691ad7f716186fda33` |
| `git-status-before.txt` | 5002 | `29f52ebc5efe75015c91e422715fb0526d685db021c6bfe60a481eef9fcae6af` |
| `git-status-after.txt` | 5002 | `29f52ebc5efe75015c91e422715fb0526d685db021c6bfe60a481eef9fcae6af` |
| `tracked-modifications.patch` | 1250 | `c35a96109fc0747b14f7bf0191e869bdabbda4e73d9913b8c3fdf9966ddbeb6f` |
| `untracked-inventory.txt` | 449 | `fefc26773133049dc50e58723a160bdae44c2e82006a79e4df359c909c91a72a` |
| `delta-vs-before.txt` | 0 | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `verify.sh` | 1071 | `1aaa8c3a507305e5dc10216ccc8456076b5f1eb96fc97421ea61efed65dfd91c` |

### Preserved untracked file hashes (see `untracked-inventory.txt`)

| File | Size | SHA-256 |
|---|---:|---|
| `untracked/src/app/api/shop/settings/route.ts` | 2723 | `775cf29ff003078e7e3d1b1d2d938017305e9b60fce24f92056931728b81c086` |
| `untracked/src/app/me/shop/settings/page.tsx` | 2112 | `c7cf846ef288cf692e1f79fc56fab2d8c1fe35594379a73f43d7593ff143b5cf` |
| `untracked/src/app/me/shop/settings/ShopSettingsForm.tsx` | 2104 | `b7aad0ba869f45e86661f19c5232af1486001c35c606a05c054c194e4be6619c` |

## Working-tree isolation check

`delta-vs-before.txt` is empty (0 bytes). That means `git status --short`
was byte-identical before and after this snapshot was written. The
`.preservation/` directory is already represented in `git status` as the
top-level untracked entry `?? .preservation/` (created by the earlier
Friends Chat preservation session), so adding the
`.preservation/shop-basics-2026-12-29/...` subtree produced no new status
line. No source file, migration file, or any other tracked/untracked path
elsewhere in the tree was touched by this session.

## Scope of modifications captured

`tracked-modifications.patch` is intentionally restricted to
`src/app/me/shop/page.tsx` only. The whole-tree diff is already preserved
under `.preservation/friends-chat-2026-12-29/tracked-modifications.patch`
and is NOT duplicated here.

## Verification

Re-verify integrity at any time:

```bash
bash .preservation/shop-basics-2026-12-29/verify.sh
```

Expected result:

```
ok: untracked/src/app/api/shop/settings/route.ts
ok: untracked/src/app/me/shop/settings/page.tsx
ok: untracked/src/app/me/shop/settings/ShopSettingsForm.tsx
verify: OK
```

Exit code 0 = ok. Last run during capture: exit 0.

Independent spot-check commands:

```bash
sha256sum .preservation/shop-basics-2026-12-29/untracked/src/app/api/shop/settings/route.ts
sha256sum .preservation/shop-basics-2026-12-29/untracked/src/app/me/shop/settings/page.tsx
sha256sum .preservation/shop-basics-2026-12-29/untracked/src/app/me/shop/settings/ShopSettingsForm.tsx
diff -q src/app/api/shop/settings/route.ts .preservation/shop-basics-2026-12-29/untracked/src/app/api/shop/settings/route.ts
diff -q src/app/me/shop/settings/page.tsx .preservation/shop-basics-2026-12-29/untracked/src/app/me/shop/settings/page.tsx
diff -q src/app/me/shop/settings/ShopSettingsForm.tsx .preservation/shop-basics-2026-12-29/untracked/src/app/me/shop/settings/ShopSettingsForm.tsx
git diff HEAD -- src/app/me/shop/page.tsx | diff - .preservation/shop-basics-2026-12-29/tracked-modifications.patch
```

## Isolation from the Friends Chat snapshot

This directory and the Friends Chat preservation directory
(`.preservation/friends-chat-2026-12-29/`) are strictly independent. This
session did not read, write, rename, or otherwise mutate anything inside
the Friends Chat snapshot.
