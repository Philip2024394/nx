# NEX

Personal chat + shop PWA. Every user has their own NEX identity, URL, chat interface and optional shop.

## Development

```bash
pnpm install
pnpm dev     # http://localhost:3000
```

Demo destinations seeded on first boot: `/alex`, `/maya`.

## Governance

- Separate from the canonical `nexapp` repo on this laptop. This is a fresh repository at the owner's instruction.
- **No** live Supabase project is bound. Local JSON store lives at `data/store.json` (gitignored). The Supabase migration in `migrations/0001_init.sql` is for review only — applying it requires separate owner approval.
- **No** live billing. Subscription endpoints record intent only.
- **No** push to origin without explicit owner authorisation.

## Architecture

- `src/app/` — Next.js 15 App Router routes.
- `src/app/[slug]/` — personal destination (header + 4 nav icons + chat + shop).
- `src/app/api/` — JSON API routes (messages, conversations, presence, products, subscribe, claim).
- `src/lib/data/store.ts` — the only module that knows how data is persisted. Swap for Supabase here when the gate clears.
- `src/lib/session/session.ts` — guest-first HMAC-signed cookie sessions.

## Three identity states

1. **NEX Guest** — automatic, no registration. Can send and receive messages.
2. **Claimed NEX** — guest claimed into a permanent account. Same user id, lineage preserved.
3. **NEX Business** — claimed + shop active.

One coherent identity architecture, not three unrelated account systems.
