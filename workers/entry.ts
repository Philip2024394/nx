/**
 * Worker entry wrapper.
 *
 * `main` in wrangler.toml points at this file when the Durable Object
 * ships. It re-exports:
 *   • the OpenNext-generated Next.js handler as `default` — handles all
 *     normal HTTP routes.
 *   • `NexChatMailbox`                                   — the Durable
 *     Object class bound as NEX_CHAT_DO.
 *
 * Build order:
 *   1. `npx opennextjs-cloudflare build`
 *      → produces .open-next/worker.js (default fetch handler).
 *   2. wrangler bundles this file; its import pulls the generated
 *      worker in, and the DO class export sits next to it so the
 *      Cloudflare runtime can instantiate the namespace.
 *
 * Until "approve deploy" lands, wrangler.toml still points at
 * `.open-next/worker.js` directly. Flip `main = "workers/entry.ts"`
 * (or a built variant) as part of that gate.
 */

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-expect-error — resolved at wrangler bundle time, not by tsc here.
import handler from '../.open-next/worker.js';

export { NexChatMailbox } from './nex-chat-mailbox';
export default handler;
