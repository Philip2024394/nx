#!/usr/bin/env node
/**
 * HQ Managed Accounts — NEX Live feed seed CLI (authored 2027-01-01).
 *
 * Reads scripts/hq-live-feed-media-register.json and, for every HQ-managed
 * account listed there:
 *   1. Publishes ONE image FeedPost attributed to the correct NexUser id
 *      via createHqLivePost + publishHqLivePost (the same helpers the HQ
 *      UI uses).
 *   2. Fans out 3 realistic, content-matched public comments on that post
 *      written by OTHER HQ-managed users via createHqComment (the explicit-
 *      authorUserId path I added for exactly this scenario — the public
 *      POST /api/live/posts/[id]/comments route derives author from
 *      session only and can't attribute to a specific managed identity).
 *
 * Idempotency:
 *   • A sidecar ledger at data/hq-live-seed.ledger.json records every
 *     seeded (slug → postId + commentIds + media + createdAt). If the
 *     ledger's recorded postId still exists in the Live store (and is
 *     still lifecycle=published), that user is skipped on rerun.
 *   • Removing or pruning a ledger entry is the supported way to re-seed
 *     a single user without wiping the whole feed.
 *
 * Boundary discipline:
 *   • Zero migrations, zero commits, zero pushes.
 *   • Writes ONLY through the documented in-process HQ helpers plus
 *     __unsafe_persistSoon() to flush, matching the pattern used by
 *     scripts/hq-seed-accounts.ts.
 *   • Media files are already on disk under public/uploads/live-media/
 *     hq-seed/ — the seed does NOT download them; scripts/hq-live-feed-
 *     media-register.json is the authoritative provenance document.
 *
 * Usage:
 *   node --experimental-strip-types scripts/hq-seed-live-feed.ts
 *
 * Exit codes:
 *   0 — everything requested either seeded or already seeded (idempotent).
 *   1 — unexpected failure (stack printed).
 *   2 — at least one register item could not resolve to an HQ-managed
 *       NexUser (missing account / suspended / slug typo).
 */
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import {
  listHqManagedUsers,
  createHqLivePost,
  publishHqLivePost,
  createHqComment,
  listHqCreatorPosts,
} from '../src/lib/hq/accounts/store.ts';
import { getPost as getLivePost, __flushNow as flushLiveNow } from '../src/lib/live/store.ts';
import { __unsafe_persistSoon } from '../src/lib/data/store.ts';

const HQ_ACTOR = 'hq-seed-live';

const REGISTER_PATH = resolve(process.cwd(), 'scripts/hq-live-feed-media-register.json');
const LEDGER_PATH = resolve(process.cwd(), 'data/hq-live-seed.ledger.json');

interface RegisterItem {
  slug: string;
  nexId: string;
  displayName: string;
  occupation: string;
  sourceId: string;
  sourceUrl: string;
  sourceTitle: string;
  filename: string;
  publicPath: string;
  format: 'jpeg' | 'png' | 'webp';
  width: number;
  height: number;
  bytes: number;
  contentMatch: string;
}

interface Register {
  version: number;
  items: RegisterItem[];
}

interface LedgerEntry {
  slug: string;
  creatorUserId: string;
  postId: string;
  mediaSrc: string;
  caption: string;
  commentIds: string[];
  seededAt: string;
}

interface Ledger {
  version: number;
  entries: Record<string, LedgerEntry>;
}

function loadLedger(): Ledger {
  if (!existsSync(LEDGER_PATH)) return { version: 1, entries: {} };
  try {
    const raw = readFileSync(LEDGER_PATH, 'utf8');
    const j = JSON.parse(raw) as Ledger;
    if (!j.entries) j.entries = {};
    return j;
  } catch {
    return { version: 1, entries: {} };
  }
}

function saveLedger(l: Ledger): void {
  mkdirSync(dirname(LEDGER_PATH), { recursive: true });
  writeFileSync(LEDGER_PATH, JSON.stringify(l, null, 2), 'utf8');
}

/**
 * Per-creator caption. Honest, plausible-human tone — no fabricated
 * business metrics (no "sold 200 units", "booked out till June", etc.).
 */
const CAPTIONS: Record<string, string> = {
  'mira-maker':
    'Finished a walnut-dyed bifold this week — hand-stitched with linen thread on the saddle stitch pony. Happy to quote commissions, typical lead time two to three weeks.',
  'mornings-cafe':
    'Today\u2019s single-origin is a washed Ethiopian — bright, floral, plays beautifully as a flat white. Pastries restocked at 9 and 12.',
  'pedal-shop':
    'Friday\u2019s service queue — three road bikes and a gravel build going back out tomorrow. Message before dropping in and we\u2019ll try to fit you in same week.',
  'margin-books':
    'Pulled a new table for short-story collections this morning. Secondhand shelf has just had a good refresh — come and graze.',
  'wildstem-florist':
    'This week\u2019s seasonal bouquet — British-grown cosmos, dahlias and scabious. Subscriptions reopen next month, drop a message if you\u2019d like a reminder.',
  'aina-photo':
    'Early morning up at the terraces in Tegallalang — the light between five and six is why you set the alarm. Editorial portfolio updates coming through the week.',
  'suara-podcast':
    'This Sunday\u2019s episode: the neighbourhoods keeping the kopi tradition alive after midnight. Recording in Menteng and Glodok this week.',
  'chef-rafa':
    'Tonight\u2019s six-seater — duck breast, parsnip purée, charred brassicas. Market was kind this morning. Private bookings DM or link in bio.',
  'dj-selene':
    'Thursday bar residency mix was a slow build — ambient to afro-house. Recording the next one for the Mixcloud archive. Weddings still open July onward.',
  'june-illustrator':
    'Roughs for a children\u2019s picture-book proposal going to the editor today. Pencil first, colour layer tomorrow. Editorial slots open for spring.',
  'owen-writer':
    'Finished a founder piece this morning for a climate-tech startup — 1,200 words, plain English, no jargon. Plenty of interview time makes the whole difference.',
  'kaur-accounts':
    'Year-end closing season — a reminder that sole traders with January self-assessment are better off booking the call in the next two weeks rather than late December.',
  'tomek-electric':
    'EV charger install this morning — 7 kW tethered unit, clean cable run, certificate issued same day. Fuse-board upgrades still booking into next month.',
  'anja-translator':
    'Working through a Swedish literary translation — short-story collection, publisher turnaround end of Q1. Commercial slots still open for shorter pieces this month.',
  'maths-with-leo':
    'Revision block for Year 12 methods — integration by substitution today. Free first session is still the best way to see if we\u2019re a fit.',
  'physio-brennan':
    'Return-to-run programme week three for a post-ACL patient. Slow and measured beats impressive every time. New patient slots open Tuesdays and Thursdays.',
  'x-rated-boss':
    'Setting up for the weekend market in Yogyakarta. Product listings will go live on our NEX shop once the first batch is staged — watch this space.',
  'citywide-lock':
    'Early-morning lockout call in Lincoln Park — on-site in 35 minutes, new deadbolt, matched keys. Upfront quote before any work starts, as always.',
  alex:
    'Slow morning at home — coffee first, then the to-do list. Couple of meetings later but nothing urgent until tomorrow.',
  clare:
    'Walk along the park this afternoon — leaves are finally turning. Clearing the head before an evening of admin.',
};

/**
 * Comments per post. Each entry is `{ commenterSlug, body }` — commenter
 * MUST not be the creator. Three comments per post is enough to make the
 * feed feel alive without being noise.
 */
const COMMENTS: Record<string, { commenterSlug: string; body: string }[]> = {
  'mira-maker': [
    { commenterSlug: 'owen-writer', body: 'Saddle stitch is such a different finish. Do you offer custom belt sizing?' },
    { commenterSlug: 'margin-books', body: 'Beautiful work — would one of these handle being carted around in a book bag?' },
    { commenterSlug: 'kaur-accounts', body: 'Love the walnut tone. What dye do you use?' },
  ],
  'mornings-cafe': [
    { commenterSlug: 'owen-writer', body: 'Washed Ethiopian as a flat white is a very specific kind of Tuesday good.' },
    { commenterSlug: 'margin-books', body: 'Any chance of the pastry list before 9? Plans to walk over.' },
    { commenterSlug: 'pedal-shop', body: 'Mid-ride coffee stop sorted — see you Saturday.' },
  ],
  'pedal-shop': [
    { commenterSlug: 'mornings-cafe', body: 'Will the gravel build be ready Friday? Thinking about dropping mine in for a bearing check.' },
    { commenterSlug: 'owen-writer', body: 'Appreciate the message-first policy — avoids the awkward walk-in queue.' },
    { commenterSlug: 'wildstem-florist', body: 'Picked up my bike last month — still running like new. Thanks again.' },
  ],
  'margin-books': [
    { commenterSlug: 'anja-translator', body: 'A shelf refresh is always dangerous for my wallet. Which new short stories are you highlighting?' },
    { commenterSlug: 'owen-writer', body: 'Best short-story tables in the south-west, no question.' },
    { commenterSlug: 'mornings-cafe', body: 'Coming down Saturday — save me the Lucia Berlin if it\u2019s on the shelf.' },
  ],
  'wildstem-florist': [
    { commenterSlug: 'mira-maker', body: 'Those colours are perfect for the season. How long does a subscription run for?' },
    { commenterSlug: 'aina-photo', body: 'Gorgeous palette — would love to photograph one of these arrangements.' },
    { commenterSlug: 'kaur-accounts', body: 'Mum would love one of these. Do you deliver to the Midlands?' },
  ],
  'aina-photo': [
    { commenterSlug: 'suara-podcast', body: 'That light is unreal. We should collaborate on a piece about the farmers working the terraces.' },
    { commenterSlug: 'june-illustrator', body: 'The colour graduation in the wet field is beautiful. Editorial portfolio refresh?' },
    { commenterSlug: 'x-rated-boss', body: 'Welcome to Indonesia in the frame. Let me know if you\u2019re ever up in Yogyakarta.' },
  ],
  'suara-podcast': [
    { commenterSlug: 'aina-photo', body: 'Glodok at night is a story on its own. Happy to tag along with a camera if it helps.' },
    { commenterSlug: 'x-rated-boss', body: 'Will send a few names from the Yogyakarta kopi scene if you ever expand the route.' },
    { commenterSlug: 'chef-rafa', body: 'Count me in as a listener — the food episodes are consistently the best ones.' },
  ],
  'chef-rafa': [
    { commenterSlug: 'dj-selene', body: 'Duck breast and a slow Thursday playlist — that\u2019s a whole evening booked.' },
    { commenterSlug: 'wildstem-florist', body: 'Love the plating. Table flowers available if you ever want to bundle.' },
    { commenterSlug: 'owen-writer', body: 'That charred brassica section of the menu is the one that sells it.' },
  ],
  'dj-selene': [
    { commenterSlug: 'chef-rafa', body: 'That slow-build ambient into afro-house is exactly the dinner-then-dance pattern I use.' },
    { commenterSlug: 'june-illustrator', body: 'Mixcloud drop me a ping when the next one is up.' },
    { commenterSlug: 'physio-brennan', body: 'July wedding — dropping you a DM about availability.' },
  ],
  'june-illustrator': [
    { commenterSlug: 'margin-books', body: 'Children\u2019s picture books are what keep the shop alive — shout when it\u2019s out.' },
    { commenterSlug: 'aina-photo', body: 'Pencil-first is the only way. Colour mistakes compound otherwise.' },
    { commenterSlug: 'owen-writer', body: 'Editor lucky to see these roughs on a Tuesday.' },
  ],
  'owen-writer': [
    { commenterSlug: 'kaur-accounts', body: 'Plain English + interview time is where the best founder pieces come from.' },
    { commenterSlug: 'anja-translator', body: 'Agreed — the interview hour saves the rewrite hour three times over.' },
    { commenterSlug: 'june-illustrator', body: 'Do you take editorial commissions at short notice? Have a brief I\u2019d love a second pair of eyes on.' },
  ],
  'kaur-accounts': [
    { commenterSlug: 'tomek-electric', body: 'Booking the call this week — tax year catches me every single time.' },
    { commenterSlug: 'mira-maker', body: 'Thanks for flagging the deadline. Message on Tuesday to arrange.' },
    { commenterSlug: 'owen-writer', body: 'Every sole trader I know needs this reminder on the first of December.' },
  ],
  'tomek-electric': [
    { commenterSlug: 'kaur-accounts', body: 'Fuse board next month — I\u2019ll drop you a message Monday.' },
    { commenterSlug: 'pedal-shop', body: 'Clean cable run is the thing most installers cut corners on. Respect.' },
    { commenterSlug: 'citywide-lock', body: 'Certificate-same-day is the professional bar. Appreciate it.' },
  ],
  'anja-translator': [
    { commenterSlug: 'margin-books', body: 'Short-story collection sounds perfect for one of our shelf features. Who\u2019s the author?' },
    { commenterSlug: 'owen-writer', body: 'Swedish literary work at that turnaround is serious — good luck.' },
    { commenterSlug: 'june-illustrator', body: 'If the publisher ever wants internal illustrations alongside the translation, let me know.' },
  ],
  'maths-with-leo': [
    { commenterSlug: 'owen-writer', body: 'Free first session is the right model — lowers the barrier for the students who need it most.' },
    { commenterSlug: 'kaur-accounts', body: 'Recommended you to a friend\u2019s daughter last week. Fingers crossed.' },
    { commenterSlug: 'physio-brennan', body: 'Integration by substitution — the one that gets everyone in week three.' },
  ],
  'physio-brennan': [
    { commenterSlug: 'dj-selene', body: 'Post-ACL running return is such a tightrope — great to see a measured programme.' },
    { commenterSlug: 'maths-with-leo', body: 'Will book a Tuesday after exam period finishes.' },
    { commenterSlug: 'chef-rafa', body: 'Slow-and-measured is the right line. Sending a friend your way next week.' },
  ],
  'x-rated-boss': [
    { commenterSlug: 'aina-photo', body: 'Will come by the market next time I\u2019m in Jogja — happy to do a portrait series if helpful.' },
    { commenterSlug: 'suara-podcast', body: 'Would love to feature the shop on the neighbourhoods episode. Drop us a message.' },
    { commenterSlug: 'citywide-lock', body: 'Congrats on the launch — keep the updates coming.' },
  ],
  'citywide-lock': [
    { commenterSlug: 'tomek-electric', body: 'Upfront quote is the right call — too many cowboys in this trade.' },
    { commenterSlug: 'kaur-accounts', body: 'Saved your number last month after the key snap. Thanks again.' },
    { commenterSlug: 'owen-writer', body: '35-minute response in Lincoln Park is genuinely impressive.' },
  ],
  alex: [
    { commenterSlug: 'clare', body: 'This is basically me every Sunday.' },
    { commenterSlug: 'mornings-cafe', body: 'Coffee first is the only rule worth keeping.' },
    { commenterSlug: 'owen-writer', body: 'Slow mornings are a feature, not a bug.' },
  ],
  clare: [
    { commenterSlug: 'alex', body: 'Walking the park is a good pre-admin reset.' },
    { commenterSlug: 'wildstem-florist', body: 'Autumn in the park is the best season for colour.' },
    { commenterSlug: 'aina-photo', body: 'The turning leaves always photograph better than people think they will.' },
  ],
};

interface Summary {
  totalRegister: number;
  seeded: number;
  skippedAlready: number;
  missingUsers: string[];
  commentsWritten: number;
  commentsMissingAuthor: Array<{ postSlug: string; commenterSlug: string }>;
}

async function main(): Promise<void> {
  const raw = readFileSync(REGISTER_PATH, 'utf8');
  const register = JSON.parse(raw) as Register;
  const ledger = loadLedger();

  const managed = await listHqManagedUsers();
  const bySlug = new Map(managed.map((u) => [u.slug ?? '', u]));

  const summary: Summary = {
    totalRegister: register.items.length,
    seeded: 0,
    skippedAlready: 0,
    missingUsers: [],
    commentsWritten: 0,
    commentsMissingAuthor: [],
  };

  for (const item of register.items) {
    const user = bySlug.get(item.slug);
    if (!user) {
      summary.missingUsers.push(item.slug);
      continue;
    }

    // Idempotency: if the ledger records a postId for this slug AND the
    // post still exists + is published, skip. Also, even without a ledger,
    // skip if the user already has a published post with the exact caption
    // we'd write (defends against a ledger delete without a store reset).
    const caption = CAPTIONS[item.slug];
    if (!caption) {
      summary.missingUsers.push(`${item.slug} (no caption)`);
      continue;
    }

    const ledgerEntry = ledger.entries[item.slug];
    if (ledgerEntry) {
      const existing = await getLivePost(ledgerEntry.postId);
      if (existing && existing.lifecycle === 'published') {
        summary.skippedAlready++;
        continue;
      }
    }
    const existingPosts = await listHqCreatorPosts(user.id);
    if (existingPosts.some((p) => p.lifecycle === 'published' && p.caption === caption)) {
      summary.skippedAlready++;
      continue;
    }

    // 1. Draft the post.
    const draft = await createHqLivePost(
      user.id,
      {
        kind: 'image',
        caption,
        audience: 'public',
        mediaSrc: item.publicPath,
        mediaMime: `image/${item.format}`,
        mediaWidth: item.width,
        mediaHeight: item.height,
        mediaBackgroundColor: '#111',
      },
      HQ_ACTOR,
    );
    if (!draft) {
      summary.missingUsers.push(`${item.slug} (createHqLivePost null)`);
      continue;
    }

    // 2. Publish.
    const published = await publishHqLivePost(draft.id, HQ_ACTOR);
    if (!published) {
      summary.missingUsers.push(`${item.slug} (publishHqLivePost null)`);
      continue;
    }

    // 3. Fan out comments from OTHER HQ users.
    const commentPlan = COMMENTS[item.slug] ?? [];
    const commentIds: string[] = [];
    for (const c of commentPlan) {
      if (c.commenterSlug === item.slug) continue; // defensive
      const commenter = bySlug.get(c.commenterSlug);
      if (!commenter) {
        summary.commentsMissingAuthor.push({ postSlug: item.slug, commenterSlug: c.commenterSlug });
        continue;
      }
      const row = await createHqComment(published.id, commenter.id, c.body, HQ_ACTOR);
      if (row) {
        commentIds.push(row.id);
        summary.commentsWritten++;
      } else {
        summary.commentsMissingAuthor.push({ postSlug: item.slug, commenterSlug: c.commenterSlug });
      }
    }

    // 4. Update ledger.
    ledger.entries[item.slug] = {
      slug: item.slug,
      creatorUserId: user.id,
      postId: published.id,
      mediaSrc: item.publicPath,
      caption,
      commentIds,
      seededAt: new Date().toISOString(),
    };
    summary.seeded++;
  }

  // Persist store.json (data store) + live.json (Live store — separate
  // debounced persist layer) + ledger. Both flushes are synchronous from
  // the caller's point of view: data/store.ts's __unsafe_persistSoon()
  // completes its write; live/store.ts's __flushNow() cancels any pending
  // debounce and awaits the on-disk write. Without the live-store flush
  // the debounced persist races process exit and live.json is left empty.
  await __unsafe_persistSoon();
  await flushLiveNow();
  saveLedger(ledger);

  // eslint-disable-next-line no-console
  console.log(JSON.stringify(summary));
  if (summary.missingUsers.length > 0) process.exit(2);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[hq-seed-live-feed] failed', err);
  process.exit(1);
});
