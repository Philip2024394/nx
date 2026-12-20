/**
 * NEX Daily Thought™ — content catalog.
 *
 * Owner directive 2026-12-20 (NEX DAILY THOUGHT):
 *   "Every user receives one Daily Thought per calendar day."
 *   "It should feel like a small daily reward — something positive
 *    they have discovered, not an advert, notification or
 *    interruption."
 *   "Daily thoughts can include: inspiration / business wisdom /
 *    life lessons / positive reminders / interesting ideas / light-
 *    hearted and fun thoughts."
 *
 * Owner directive 2026-12-20 (expansion): "research 200 different
 * wise daily sentences — so user doesn't see the same or remember
 * from two months ago". The catalog therefore now holds 200 entries
 * (50 inspiration / 50 business / 50 life / 50 fun), which gives a
 * daily viewer roughly 6½ months of non-repeats under the
 * deterministic date selector.
 *
 * This file is the single source of truth for which thoughts exist.
 * Adding a thought is a one-line edit: append a row to
 * DAILY_THOUGHT_CATALOG, done — no DB migration, no restart ritual.
 *
 * Content rules the author (owner or a trusted curator) must follow:
 *   - British English spelling throughout.
 *   - Short enough that someone can read it in under 15 seconds.
 *   - Positive, honest, and genuinely useful or warming. No ads, no
 *     "coming soon" teasers, no calls to action.
 *   - One clear thought per entry. If the body needs three paragraphs,
 *     cut it to one.
 *   - No external links, no mentions of a specific NEX customer, no
 *     dated references ("as of 2026", "last Tuesday") — a thought
 *     drawn today might re-appear months from now by rotation.
 *   - No political or religion-specific statements.
 *   - No fabricated author attributions. If a line sounds like a
 *     quotation, say it in your own voice instead.
 *   - No generic motivational clichés ("live, laugh, love"). Aim for
 *     something that sounds written, not generated.
 *   - No medical, legal, or financial advice phrased as instruction.
 *     "Rest well" is fine; "take two aspirin" is not.
 *
 * The daily selection is deterministic by calendar date (see
 * `selection.ts`), so content ordering here is NOT the user-visible
 * order. The `id` must be stable once published, because reactions
 * are keyed by (viewerId, date, thoughtId).
 */

export type DailyThoughtCategory =
  | 'inspiration'
  | 'business'
  | 'life'
  | 'fun';

export const DAILY_THOUGHT_CATEGORY_LABELS: Record<DailyThoughtCategory, string> = {
  inspiration: 'Inspiration',
  business: 'Business wisdom',
  life: 'Life lesson',
  fun: 'A smile',
};

export type DailyThought = {
  /** Stable identifier. Never rename once published. */
  id: string;
  /** Which bucket this thought is drawn from — surfaces as a small
   *  label above the body so the user knows the tone they're about to
   *  read. */
  category: DailyThoughtCategory;
  /** Short title — one line, under 40 characters. Appears above body. */
  title: string;
  /** Main thought. Two short sentences max. Under 180 characters. */
  body: string;
};

/**
 * The catalog. Size chosen so the rotation period comfortably exceeds
 * six months — a viewer who checks every day will not see the same
 * thought twice inside half a year. Keep entries grouped loosely by
 * category for authoring convenience; runtime selection ignores
 * groupings and pulls a deterministic index from the date.
 */
export const DAILY_THOUGHT_CATALOG: readonly DailyThought[] = [
  // ── Inspiration ────────────────────────────────────────────────
  {
    id: 'insp-progress-is-progress',
    category: 'inspiration',
    title: 'Progress is progress',
    body: 'A little progress is still progress. Don’t underestimate what you achieve by simply not giving up.',
  },
  {
    id: 'insp-small-steps',
    category: 'inspiration',
    title: 'Small steps count',
    body: 'The small things you do today compound. A quiet decade of small steps beats a loud week of grand plans.',
  },
  {
    id: 'insp-start-messy',
    category: 'inspiration',
    title: 'Start before you’re ready',
    body: 'Most good things began messy. The polish arrives after the start, not before it.',
  },
  {
    id: 'insp-already-enough',
    category: 'inspiration',
    title: 'You already have enough',
    body: 'You already have the tools to begin the next useful thing. Starting is almost always more valuable than planning the perfect start.',
  },
  {
    id: 'insp-courage-quiet',
    category: 'inspiration',
    title: 'Quiet courage counts',
    body: 'Courage is often quiet. Showing up for a hard conversation, or an ordinary Tuesday, is the real thing.',
  },
  {
    id: 'insp-hope-is-practical',
    category: 'inspiration',
    title: 'Hope is practical',
    body: 'Hope isn’t naive — it’s what lets you keep trying when the obvious answer is to stop.',
  },
  {
    id: 'insp-today-counts',
    category: 'inspiration',
    title: 'Today counts',
    body: 'Today is a real day, not a rehearsal. Spend a little of it on something you’ll be glad you did.',
  },
  {
    id: 'insp-done-not-perfect',
    category: 'inspiration',
    title: 'Done beats perfect',
    body: 'Perfect is a very polite word for never. Ship the imperfect version and let real feedback shape the next one.',
  },
  {
    id: 'insp-ceiling-is-paper',
    category: 'inspiration',
    title: 'The ceiling is paper',
    body: 'Most of what feels like a ceiling is a sheet of paper you haven’t pushed through. One honest attempt usually tears it.',
  },
  {
    id: 'insp-mind-your-own-race',
    category: 'inspiration',
    title: 'Mind your own race',
    body: 'Comparison is theft from your own progress. The person next to you is running an entirely different race.',
  },
  {
    id: 'insp-sign-the-work',
    category: 'inspiration',
    title: 'Sign the work',
    body: 'Put your name on what you do. The quiet pride of ownership outlives any applause.',
  },
  {
    id: 'insp-second-try',
    category: 'inspiration',
    title: 'The second try',
    body: 'The first try teaches; the second try does the work. Most things only truly begin on the second attempt.',
  },
  {
    id: 'insp-dread-is-heaviest',
    category: 'inspiration',
    title: 'The dread is the heaviest part',
    body: 'Hard things shrink once you start them. The dread is the heaviest part — the doing is almost always lighter.',
  },
  {
    id: 'insp-nobody-watches-that-closely',
    category: 'inspiration',
    title: 'Nobody is watching that closely',
    body: 'Nobody is watching you as closely as you fear. Act as if your embarrassment is private — because it almost always is.',
  },
  {
    id: 'insp-good-enough-days',
    category: 'inspiration',
    title: 'Good enough days',
    body: 'A good day isn’t a perfect day. It’s a day you didn’t abandon yourself on.',
  },
  {
    id: 'insp-keep-word-to-yourself',
    category: 'inspiration',
    title: 'Keep your word to yourself',
    body: 'The promises you make to yourself are the most important ones. Keep a few and your confidence rebuilds quietly.',
  },
  {
    id: 'insp-discipline-is-self-respect',
    category: 'inspiration',
    title: 'Discipline is self-respect',
    body: 'Discipline isn’t punishment. It’s self-respect in motion, repeated often enough to become a habit.',
  },
  {
    id: 'insp-quiet-effort',
    category: 'inspiration',
    title: 'Quiet effort',
    body: 'The work nobody sees is what shapes the work everyone does. Keep going when the room is empty.',
  },
  {
    id: 'insp-new-is-allowed',
    category: 'inspiration',
    title: 'New is allowed',
    body: 'You’re allowed to be new at this. Every expert was clumsy on day one — nobody tells that part of the story.',
  },
  {
    id: 'insp-momentum-beats-motivation',
    category: 'inspiration',
    title: 'Momentum beats motivation',
    body: 'Motivation fades; momentum is built. Start the thing before you feel like it and the feeling usually catches up.',
  },
  {
    id: 'insp-showing-up-compounds',
    category: 'inspiration',
    title: 'Showing up compounds',
    body: 'Showing up has compound interest. One ordinary day repeated for a year looks like a transformation from outside.',
  },
  {
    id: 'insp-envy-your-own-work',
    category: 'inspiration',
    title: 'Build what you’d envy',
    body: 'Build the version of your work that you yourself would envy. That’s the honest bar — not applause, not awards.',
  },
  {
    id: 'insp-future-you-watches',
    category: 'inspiration',
    title: 'Future you is watching',
    body: 'The person you’ll be in ten years is watching what you do today. Leave them a small gift.',
  },
  {
    id: 'insp-bad-weeks-end',
    category: 'inspiration',
    title: 'Bad weeks end',
    body: 'A bad week is still a week, and weeks end. The one you’re in has an expiry date, even if you can’t see it yet.',
  },
  {
    id: 'insp-growth-looks-like-failure',
    category: 'inspiration',
    title: 'Growth looks like failure',
    body: 'Early growth often looks indistinguishable from failing. Keep going a little longer than feels wise.',
  },
  {
    id: 'insp-doubt-is-a-visitor',
    category: 'inspiration',
    title: 'Doubt is a visitor',
    body: 'Doubt is a visitor, not a resident. Offer it a cup of tea; don’t give it the spare room.',
  },
  {
    id: 'insp-map-in-your-hand',
    category: 'inspiration',
    title: 'The map is in your handwriting',
    body: 'You’re drawing the map you’ll later follow. Be kind to the cartographer — it’s still you.',
  },
  {
    id: 'insp-next-step-is-enough',
    category: 'inspiration',
    title: 'Trust the next step',
    body: 'You don’t need to see the whole staircase. You need to trust the next step and keep a hand on the rail.',
  },
  {
    id: 'insp-keep-going-quietly',
    category: 'inspiration',
    title: 'Keep going quietly',
    body: 'Noise rarely makes it happen. Quiet, steady effort nearly always does.',
  },
  {
    id: 'insp-interesting-over-impressive',
    category: 'inspiration',
    title: 'Interesting over impressive',
    body: 'Aim for interesting rather than impressive. Interesting lasts; impressive wears off by the following Thursday.',
  },
  {
    id: 'insp-practice-is-the-point',
    category: 'inspiration',
    title: 'The practice is the point',
    body: 'The thing you’re working towards is less valuable than the person you become while working towards it.',
  },
  {
    id: 'insp-one-true-page',
    category: 'inspiration',
    title: 'One true page',
    body: 'One true page beats ten clever ones. Say the honest thing and let the polish arrive later.',
  },
  {
    id: 'insp-ordinary-is-enough',
    category: 'inspiration',
    title: 'Ordinary is enough',
    body: 'What feels ordinary to you may be extraordinary to someone else. Share it before you dismiss it.',
  },
  {
    id: 'insp-make-the-call',
    category: 'inspiration',
    title: 'Make the call',
    body: 'The call you’re avoiding is usually shorter and kinder than you imagine. Make it today.',
  },
  {
    id: 'insp-look-up-more',
    category: 'inspiration',
    title: 'Look up more',
    body: 'Look up from the phone more often. Most of the best moments happen at eye level.',
  },
  {
    id: 'insp-be-your-first-believer',
    category: 'inspiration',
    title: 'Be your own first believer',
    body: 'You go first. If you can’t believe in your work before anyone else does, you’ll never give them the chance to.',
  },
  {
    id: 'insp-begin-again',
    category: 'inspiration',
    title: 'Begin again',
    body: 'You’re allowed to begin again. New year, new Monday, next hour — the permission is always available.',
  },
  {
    id: 'insp-honest-effort',
    category: 'inspiration',
    title: 'Honest effort',
    body: 'Effort without honesty is just motion. Pair the two and the work starts to mean something.',
  },
  {
    id: 'insp-long-game',
    category: 'inspiration',
    title: 'Play the long game',
    body: 'Most short-term wins are rented. The long game is where the ownership lives.',
  },
  {
    id: 'insp-finish-the-sentence',
    category: 'inspiration',
    title: 'Finish the sentence',
    body: 'Finish the thing you half-started. The world has enough promising unfinished beginnings.',
  },
  {
    id: 'insp-closer-than-it-looks',
    category: 'inspiration',
    title: 'Closer than it looks',
    body: 'Hard things are often closer than they look. Keep walking — the summit was never as far as the fog suggested.',
  },
  {
    id: 'insp-dont-shrink-to-fit',
    category: 'inspiration',
    title: 'Don’t shrink to fit',
    body: 'Don’t shrink to fit a room that didn’t bother to make space for you. Find or build a bigger one.',
  },
  {
    id: 'insp-only-you-can',
    category: 'inspiration',
    title: 'Only you can build this',
    body: 'You’re building something only you can build. Nobody else is standing in exactly your spot, seeing exactly what you see.',
  },
  {
    id: 'insp-slow-boats-arrive',
    category: 'inspiration',
    title: 'Slow boats arrive',
    body: 'Even slow boats arrive. The sea doesn’t care how fast you crossed it — only that you did.',
  },
  {
    id: 'insp-kind-inner-voice',
    category: 'inspiration',
    title: 'A kinder inner voice',
    body: 'Speak to yourself the way you’d speak to a friend you were proud of. You’ll notice the difference within a week.',
  },
  {
    id: 'insp-patience-in-disguise',
    category: 'inspiration',
    title: 'Patience in disguise',
    body: 'Most skill is patience in disguise. The person who looks talented is usually the one who didn’t give up.',
  },
  {
    id: 'insp-say-the-brave-thing',
    category: 'inspiration',
    title: 'Say the brave thing',
    body: 'The brave thing is usually the simple thing said out loud. Say it, and the next sentence gets easier.',
  },
  {
    id: 'insp-light-travels',
    category: 'inspiration',
    title: 'Light travels',
    body: 'Small acts of goodness travel further than you’ll ever know. You don’t have to see the whole journey.',
  },
  {
    id: 'insp-done-hard-things',
    category: 'inspiration',
    title: 'You’ve done hard things',
    body: 'You’ve done hard things before. Remind yourself of that when the next hard thing arrives.',
  },
  {
    id: 'insp-take-yourself-seriously',
    category: 'inspiration',
    title: 'Take yourself seriously',
    body: 'Take your own work seriously enough to protect it. If you won’t, nobody else will.',
  },

  // ── Business wisdom ───────────────────────────────────────────
  {
    id: 'biz-listen-more',
    category: 'business',
    title: 'Listen more than you speak',
    body: 'Customers rarely say exactly what they want. They do, however, tell you what hurts — if you’re quiet enough to hear it.',
  },
  {
    id: 'biz-trust-is-the-product',
    category: 'business',
    title: 'Trust is the product',
    body: 'The feature customers come back for is the one that didn’t let them down. Reliability beats novelty almost every time.',
  },
  {
    id: 'biz-sell-the-outcome',
    category: 'business',
    title: 'Sell the outcome',
    body: 'People don’t buy drills — they buy a hole in the wall. Describe the outcome, not the mechanism.',
  },
  {
    id: 'biz-simple-wins',
    category: 'business',
    title: 'Simple wins',
    body: 'A simple thing that works beats a clever thing that mostly works. Remove one feature before adding two.',
  },
  {
    id: 'biz-one-promise',
    category: 'business',
    title: 'One promise, kept',
    body: 'One promise kept builds more loyalty than ten promises made. Be careful what you offer, generous with what you deliver.',
  },
  {
    id: 'biz-know-your-numbers',
    category: 'business',
    title: 'Know your numbers',
    body: 'If you can’t say roughly what a customer costs and what they’re worth, every other decision is a guess dressed up as strategy.',
  },
  {
    id: 'biz-your-time-matters',
    category: 'business',
    title: 'Your time is a cost',
    body: 'An unpaid hour spent on the wrong thing is still an hour. Price your time even when no one is billing you.',
  },
  {
    id: 'biz-say-no',
    category: 'business',
    title: 'Learn to say no',
    body: 'Every yes to a distraction is a no to the thing you said mattered most. Say no gently, but say it.',
  },
  {
    id: 'biz-charge-for-value',
    category: 'business',
    title: 'Charge for value',
    body: 'Charge for the value you create, not the hours you log. Hours are what you spent; value is what you delivered.',
  },
  {
    id: 'biz-fire-wrong-customer',
    category: 'business',
    title: 'Fire the wrong customer',
    body: 'Keeping the wrong customer costs more than losing them. The right ones are hiding behind the one you’re tolerating.',
  },
  {
    id: 'biz-boring-businesses-pay',
    category: 'business',
    title: 'Boring businesses pay',
    body: 'Boring businesses quietly make the most money. Excitement is an expensive marketing habit.',
  },
  {
    id: 'biz-slow-nod-is-no',
    category: 'business',
    title: 'The slow nod is a no',
    body: 'A slow nod from a prospect is usually a polite no. Move on — don’t spend weeks chasing hesitation.',
  },
  {
    id: 'biz-cash-flow-first',
    category: 'business',
    title: 'Cash flow first',
    body: 'Profit is a theory until the cash arrives. A profitable business can still go bankrupt if the timing is wrong.',
  },
  {
    id: 'biz-specialists-get-paid',
    category: 'business',
    title: 'Specialists get paid',
    body: 'Generalists do everything acceptably; specialists get paid twice for doing one thing superbly.',
  },
  {
    id: 'biz-brand-is-the-leaving',
    category: 'business',
    title: 'Brand is what they say when you’ve gone',
    body: 'Your brand is what customers say about you after you leave the room. Shape it by what you do, not what you claim.',
  },
  {
    id: 'biz-discount-is-self-doubt',
    category: 'business',
    title: 'Discount is self-doubt',
    body: 'Every discount is a small confession of doubt in your own price. Learn to hold the number.',
  },
  {
    id: 'biz-someone-elses-inefficiency',
    category: 'business',
    title: 'Someone else’s inefficiency',
    body: 'Your margin is usually someone else’s inefficiency. Find the friction before you pick the market.',
  },
  {
    id: 'biz-audience-before-product',
    category: 'business',
    title: 'Audience before product',
    body: 'Build the audience first; the product gets easier when you already know who’s listening.',
  },
  {
    id: 'biz-documentation-pays',
    category: 'business',
    title: 'Documentation pays',
    body: 'Documentation isn’t admin — it’s leverage. The thing you write once saves you ten calls later.',
  },
  {
    id: 'biz-partnerships-fail-at-margin',
    category: 'business',
    title: 'Partnerships fail at the margin',
    body: 'Partnerships rarely blow up at the start. They erode quietly at the margins, usually over the small unsaid thing.',
  },
  {
    id: 'biz-first-hire-doubles-culture',
    category: 'business',
    title: 'The first hire doubles the culture',
    body: 'Your first hire doesn’t join the culture — they double it. Choose with that in mind.',
  },
  {
    id: 'biz-compound-trust',
    category: 'business',
    title: 'Trust compounds',
    body: 'Trust compounds exactly like interest. One good year is worth less than five ordinary ones kept honestly.',
  },
  {
    id: 'biz-fast-reply-is-competence',
    category: 'business',
    title: 'A fast reply looks like competence',
    body: 'A fast reply looks like competence even when the answer is "not sure yet — I’ll come back on Tuesday".',
  },
  {
    id: 'biz-dont-self-negotiate',
    category: 'business',
    title: 'Don’t negotiate with yourself',
    body: 'Don’t pre-emptively lower your own price in your head. Let the other side do their own bargaining.',
  },
  {
    id: 'biz-price-is-a-story',
    category: 'business',
    title: 'Price is a story',
    body: 'Price is a story, not a maths problem. Tell a better story and the number becomes easier.',
  },
  {
    id: 'biz-launch-rough',
    category: 'business',
    title: 'Launch rough',
    body: 'Launch while it still embarrasses you slightly. The embarrassment fades; the learning doesn’t.',
  },
  {
    id: 'biz-middle-option-sells',
    category: 'business',
    title: 'The middle option sells',
    body: 'Offer three options and watch the middle one sell. Offer one option and watch nothing happen.',
  },
  {
    id: 'biz-niche-to-win',
    category: 'business',
    title: 'Niche to win',
    body: '"Everyone" is not a market. Pick a smaller room and own it before you worry about the hallway.',
  },
  {
    id: 'biz-scope-creeps-unwritten',
    category: 'business',
    title: 'Scope creeps where it isn’t written',
    body: 'Scope creeps precisely where scope wasn’t written down. Write it down — even the obvious parts.',
  },
  {
    id: 'biz-win-is-in-the-third-followup',
    category: 'business',
    title: 'The win is in the third follow-up',
    body: 'The win is usually in the third follow-up, not the first pitch. Most people stop at one.',
  },
  {
    id: 'biz-meetings-are-expensive',
    category: 'business',
    title: 'Meetings are expensive',
    body: 'A meeting is salary × people × time. Don’t call one for a question an email can settle.',
  },
  {
    id: 'biz-make-the-ask-bigger',
    category: 'business',
    title: 'Make the ask bigger',
    body: 'Make the ask bigger than feels comfortable. The worst reply is a counter-offer you can live with.',
  },
  {
    id: 'biz-worst-customer-teaches',
    category: 'business',
    title: 'Your worst customer is tuition',
    body: 'Your worst customer is tuition. Read the lesson, raise the price, change the brief.',
  },
  {
    id: 'biz-margins-before-bragging',
    category: 'business',
    title: 'Margins before bragging rights',
    body: 'Build margins before you build a bigger brand. Big brands with thin margins break first in a bad quarter.',
  },
  {
    id: 'biz-steady-funds-exciting',
    category: 'business',
    title: 'Steady funds exciting',
    body: 'Steady, unglamorous revenue is what funds the exciting growth. Protect the dull half of the business.',
  },
  {
    id: 'biz-promise-realistically',
    category: 'business',
    title: 'Promise realistically, deliver early',
    body: 'Promise realistically; deliver a little early. Over-delivery is the cheapest marketing budget available.',
  },
  {
    id: 'biz-test-price-before-product',
    category: 'business',
    title: 'Test the price before the product',
    body: 'Test the price before building the product. If nobody will pay, the product never really mattered.',
  },
  {
    id: 'biz-vendors-remember',
    category: 'business',
    title: 'Vendors remember how you paid',
    body: 'Vendors remember how you paid when things were tight. Pay fairly in the lean month and you’ll get a favour in the boom one.',
  },
  {
    id: 'biz-small-book-of-mistakes',
    category: 'business',
    title: 'A small book of mistakes',
    body: 'Keep a short private log of business mistakes. Re-read it quarterly and you’ll stop paying for the same lesson twice.',
  },
  {
    id: 'biz-hire-humility',
    category: 'business',
    title: 'Hire humility',
    body: 'Hire humility before brilliance. A humble team solves bigger problems than a brilliant one at war with itself.',
  },
  {
    id: 'biz-quiet-clients-stay',
    category: 'business',
    title: 'Quiet clients stay',
    body: 'The client who asks few questions and pays on time is quietly your most profitable one. Treat them accordingly.',
  },
  {
    id: 'biz-handover-is-product',
    category: 'business',
    title: 'The handover is the product',
    body: 'The handover is the real product. A clumsy ending costs you three clean beginnings.',
  },
  {
    id: 'biz-clarity-is-an-edge',
    category: 'business',
    title: 'Clarity is an edge',
    body: 'Clarity is a competitive advantage. Most of your market is unclear; being understandable is a small superpower.',
  },
  {
    id: 'biz-culture-is-stories',
    category: 'business',
    title: 'Culture is the stories you retell',
    body: 'Culture is the stories you keep telling. Pick the ones that reward the behaviour you want more of.',
  },
  {
    id: 'biz-never-sell-hungry',
    category: 'business',
    title: 'Never sell hungry',
    body: 'Never sell on an empty stomach or a short night’s sleep. The negotiation is harder than the lunch would have been.',
  },
  {
    id: 'biz-complaints-free-consultancy',
    category: 'business',
    title: 'Complaints are free consultancy',
    body: 'A complaint is free consultancy with the urgency built in. Listen past the tone to the thing underneath.',
  },
  {
    id: 'biz-position-before-persuasion',
    category: 'business',
    title: 'Position before persuasion',
    body: 'Spend more effort on how you’re positioned than on how hard you’re persuading. The right position does half the selling.',
  },
  {
    id: 'biz-buy-from-yourself',
    category: 'business',
    title: 'Would you buy from yourself?',
    body: 'Start a business you yourself would buy from. If you wouldn’t, improve it until you would.',
  },
  {
    id: 'biz-invoice-is-the-finish-line',
    category: 'business',
    title: 'The invoice is the finish line',
    body: 'The project ends when the invoice is paid, not when the work is delivered. Don’t celebrate too early.',
  },
  {
    id: 'biz-reputation-is-the-ledger',
    category: 'business',
    title: 'Reputation is the ledger',
    body: 'Reputation is the ledger you can’t audit, but everyone else can. Keep it honest and you’ll never need to defend it.',
  },

  // ── Life lessons ──────────────────────────────────────────────
  {
    id: 'life-kindness-costs-little',
    category: 'life',
    title: 'Kindness costs little',
    body: 'A kind word costs you nothing and can change someone’s whole afternoon. Spend them freely.',
  },
  {
    id: 'life-patience',
    category: 'life',
    title: 'Patience is a skill',
    body: 'Patience isn’t waiting — it’s staying useful during the wait. It can be practised, like any other skill.',
  },
  {
    id: 'life-ask-anyway',
    category: 'life',
    title: 'Ask anyway',
    body: 'Most of the "no" you’re afraid of is imagined. Ask the question — you’ll usually be surprised.',
  },
  {
    id: 'life-sleep-is-a-strategy',
    category: 'life',
    title: 'Rest is a strategy',
    body: 'Tired decisions age badly. Give the hard call to tomorrow’s rested self whenever you can.',
  },
  {
    id: 'life-say-thank-you',
    category: 'life',
    title: 'Say thank you',
    body: 'Specific thanks are stronger than general ones. Name the thing the person did — they’ll remember it for weeks.',
  },
  {
    id: 'life-slow-down',
    category: 'life',
    title: 'Slow is often faster',
    body: 'Rushing creates work. Thirty seconds of thinking saves thirty minutes of fixing, more often than you’d guess.',
  },
  {
    id: 'life-walk-outside',
    category: 'life',
    title: 'Walk outside',
    body: 'A short walk solves more problems than most meetings. The thinking that happens between the steps is free.',
  },
  {
    id: 'life-you-are-allowed',
    category: 'life',
    title: 'You’re allowed',
    body: 'You’re allowed to change your mind. You’re allowed to rest. You’re allowed to try again.',
  },
  {
    id: 'life-not-your-worst-day',
    category: 'life',
    title: 'You are not your worst day',
    body: 'You are not your worst day, your worst week, or your worst year. You’re the whole trajectory, not the dip.',
  },
  {
    id: 'life-tidy-one-drawer',
    category: 'life',
    title: 'Tidy one drawer',
    body: 'Tidy one drawer. The small order has a surprising way of spreading into the rest of the day.',
  },
  {
    id: 'life-call-the-old-friend',
    category: 'life',
    title: 'Call the old friend',
    body: 'Call the old friend today. The longer you wait, the harder it feels — even though they’ll be delighted to hear from you.',
  },
  {
    id: 'life-hold-the-door',
    category: 'life',
    title: 'Hold the door',
    body: 'The stranger behind you holding the door is, briefly, your community. Say thanks like you meant it.',
  },
  {
    id: 'life-boring-food-often',
    category: 'life',
    title: 'Boring food, often',
    body: 'Most of your meals should be unremarkable. Save the excitement for the occasions that genuinely deserve it.',
  },
  {
    id: 'life-water-first',
    category: 'life',
    title: 'Water first',
    body: 'Water first, then opinions. Half of what you thought was a bad mood is a dehydrated afternoon.',
  },
  {
    id: 'life-small-apology',
    category: 'life',
    title: 'Apologise without "if"',
    body: 'Apologise early and specifically, without the word "if". The qualifier is what spoils it.',
  },
  {
    id: 'life-forgive-the-queue',
    category: 'life',
    title: 'Forgive the queue',
    body: 'Forgive the queue. The person at the front is doing their best, and you’re not in as much of a hurry as you feel.',
  },
  {
    id: 'life-lend-the-book',
    category: 'life',
    title: 'Lend the book',
    body: 'Lend the book you love without expecting it back. A book shared is better than a book kept on a shelf.',
  },
  {
    id: 'life-specific-compliments',
    category: 'life',
    title: 'Specific compliments',
    body: 'Vague compliments pass through people. Specific ones get kept, often for years.',
  },
  {
    id: 'life-listen-past-solving',
    category: 'life',
    title: 'Listen past solving',
    body: 'Most people don’t want the answer. They want to be understood first — and sometimes that’s the whole fix.',
  },
  {
    id: 'life-hard-chapters',
    category: 'life',
    title: 'Hard chapters are still chapters',
    body: 'The hard chapter is still part of the book. Keep turning the page — the next one is always different.',
  },
  {
    id: 'life-text-first',
    category: 'life',
    title: 'Text first',
    body: 'Be the friend who texts first. The awkward silence you’re both waiting out doesn’t belong to anyone until someone breaks it.',
  },
  {
    id: 'life-early-is-a-kindness',
    category: 'life',
    title: 'Early is a kindness',
    body: 'Being early is a small gift to the person waiting for you. Give it where you can.',
  },
  {
    id: 'life-leave-rooms-cleaner',
    category: 'life',
    title: 'Leave rooms cleaner',
    body: 'Leave every room, conversation and inbox a little better than you found it. It adds up without you noticing.',
  },
  {
    id: 'life-say-unsaid-thing',
    category: 'life',
    title: 'Say the unsaid thing',
    body: 'Say the thing you’d regret not saying. Silences last longer than embarrassments.',
  },
  {
    id: 'life-hobby-without-goals',
    category: 'life',
    title: 'A hobby without goals',
    body: 'Have one hobby with no goal attached. Something you do because it’s nice, not because it’s useful.',
  },
  {
    id: 'life-sit-with-the-feeling',
    category: 'life',
    title: 'Sit with the feeling',
    body: 'Sit with the feeling for ten minutes before deciding what to do about it. It’s usually smaller than it first looked.',
  },
  {
    id: 'life-good-book-is-companion',
    category: 'life',
    title: 'A book is a quiet companion',
    body: 'A good book is a quiet companion. Keep one in your bag for the unexpected hour.',
  },
  {
    id: 'life-learn-the-names',
    category: 'life',
    title: 'Learn the names',
    body: 'Learn the names of the people you see weekly. The world softens by a degree each time you use one.',
  },
  {
    id: 'life-keep-the-appointment',
    category: 'life',
    title: 'Keep the appointment with yourself',
    body: 'The appointment you keep with yourself matters as much as the ones you keep with others. Don’t cancel on yourself.',
  },
  {
    id: 'life-return-the-pen',
    category: 'life',
    title: 'Return the pen',
    body: 'Return the pen, the plate, the book. The small returns build the trust the bigger ones rely on.',
  },
  {
    id: 'life-old-favourites',
    category: 'life',
    title: 'Read what they loved',
    body: 'Read the books your grandparents loved. You’ll meet them in there, at the age they were when they first read it.',
  },
  {
    id: 'life-three-good-things',
    category: 'life',
    title: 'Three good things',
    body: 'Three good things, written down at the end of the day, is the cheapest therapy there is.',
  },
  {
    id: 'life-travel-light',
    category: 'life',
    title: 'Travel light',
    body: 'Travel with less than you think you’ll need. The missing item is nearly always available where you’re going.',
  },
  {
    id: 'life-short-kind-texts',
    category: 'life',
    title: 'Short, kind texts',
    body: 'A short, kind text beats a long, careful one. Send it now — the perfect version won’t arrive.',
  },
  {
    id: 'life-grief-no-timetable',
    category: 'life',
    title: 'Grief has no timetable',
    body: 'Grief doesn’t follow the schedule you’d like it to. Let it arrive when it arrives, and leave when it leaves.',
  },
  {
    id: 'life-phone-down-at-dinner',
    category: 'life',
    title: 'Phone down at dinner',
    body: 'Phone down at dinner. The person across the table is already more interesting than anything on a screen.',
  },
  {
    id: 'life-thank-the-thanker',
    category: 'life',
    title: 'Thank the thanker',
    body: 'Remember to thank the person who thanked you. Gratitude is a loop, not a line.',
  },
  {
    id: 'life-small-helps',
    category: 'life',
    title: 'The small helps',
    body: 'If you can hold a door, hold it. If you can carry a bag, carry it. The small helps are the ones you never miss doing.',
  },
  {
    id: 'life-skip-comparison',
    category: 'life',
    title: 'Skip the comparison',
    body: 'Someone else’s progress is not a comment on yours. Skip the comparison — it’s a tax on your afternoon.',
  },
  {
    id: 'life-right-book-finds-you',
    category: 'life',
    title: 'The right book finds you',
    body: 'The right book has a way of finding you at the right time. Keep browsing shelves you wouldn’t normally visit.',
  },
  {
    id: 'life-deep-breath-is-free',
    category: 'life',
    title: 'A deep breath is free',
    body: 'A deep breath is free, and it works. Use it before the email, the meeting, and the hard thought.',
  },
  {
    id: 'life-write-longhand',
    category: 'life',
    title: 'Write it longhand',
    body: 'Writing by hand slows you down enough to think. Use a pen for the things that matter.',
  },
  {
    id: 'life-let-it-land',
    category: 'life',
    title: 'Let the compliment land',
    body: 'Let the compliment land. Don’t deflect it — just say thank you and let the kindness do its work.',
  },
  {
    id: 'life-reply-to-kindness',
    category: 'life',
    title: 'Reply to kindness',
    body: 'Reply to the kind message, even days late. The sender will remember that you did.',
  },
  {
    id: 'life-fewer-screens',
    category: 'life',
    title: 'Fewer screens before bed',
    body: 'Fewer screens in the last hour of the day. Your sleep notices, even if your willpower doesn’t.',
  },
  {
    id: 'life-friend-who-remembers',
    category: 'life',
    title: 'The friend who remembers',
    body: 'Be the friend who remembers the small thing — the birthday, the appointment, the dog’s name. Nobody forgets being remembered.',
  },
  {
    id: 'life-long-bath-counts',
    category: 'life',
    title: 'A long bath counts',
    body: 'A long bath, a slow walk, an afternoon of nothing — these aren’t wasted time. They’re the margins the rest depends on.',
  },
  {
    id: 'life-notice-the-weather',
    category: 'life',
    title: 'Notice the weather',
    body: 'Notice the weather. Comment on it. It’s the oldest pleasantry for a reason — it’s shared, instantly.',
  },
  {
    id: 'life-quiet-mentor',
    category: 'life',
    title: 'The quiet mentor',
    body: 'Find the quiet mentor, not the loud one. The person who answers questions carefully usually knows the most.',
  },
  {
    id: 'life-apologise-properly',
    category: 'life',
    title: 'Apologise properly',
    body: 'A proper apology names the thing, owns it, and doesn’t say "if". That’s the whole structure.',
  },

  // ── Fun ────────────────────────────────────────────────────────
  {
    id: 'fun-tea-first',
    category: 'fun',
    title: 'Tea first',
    body: 'Few problems survive contact with a fresh cup of something warm. Try one before the hard conversation.',
  },
  {
    id: 'fun-cat-on-keyboard',
    category: 'fun',
    title: 'Cats know things',
    body: 'If a cat has taken over your keyboard, the message is clear — that task was probably not urgent anyway.',
  },
  {
    id: 'fun-tiny-win',
    category: 'fun',
    title: 'Celebrate the tiny win',
    body: 'Made the bed? Finished the email? That counts. A small cheer for yourself is remarkably legal.',
  },
  {
    id: 'fun-rename-folder',
    category: 'fun',
    title: 'Rename the folder',
    body: 'If a folder is called "Final", it is never final. A folder called "Drafts" is secretly where the real work lives.',
  },
  {
    id: 'fun-first-coffee',
    category: 'fun',
    title: 'The first coffee',
    body: 'The first coffee of the day is a tiny ceremony. Treat it like one and the rest of the day borrows a little grace.',
  },
  {
    id: 'fun-wrong-sock',
    category: 'fun',
    title: 'Wrong-sock energy',
    body: 'Some days start with the wrong sock. That’s fine — the universe owed you a small inconvenience to balance things out.',
  },
  {
    id: 'fun-dance-briefly',
    category: 'fun',
    title: 'Dance briefly',
    body: 'A ten-second dance to a favourite song in the kitchen is not undignified. It’s medicine.',
  },
  {
    id: 'fun-the-good-pen',
    category: 'fun',
    title: 'The good pen',
    body: 'Use the good pen for ordinary things. Saving it for a special occasion is how pens die unused.',
  },
  {
    id: 'fun-biscuit-before-email',
    category: 'fun',
    title: 'Biscuit before email',
    body: 'A biscuit before the difficult email improves most difficult emails. There’s no scientific study, and there doesn’t need to be.',
  },
  {
    id: 'fun-loud-kettle',
    category: 'fun',
    title: 'Loud kettle, quiet mind',
    body: 'A loud kettle is an old form of meditation. Stand near it and let the whistle settle you.',
  },
  {
    id: 'fun-forgotten-umbrella',
    category: 'fun',
    title: 'The borrowed umbrella',
    body: 'Every umbrella is on temporary loan from the person who forgot it on the train. Pass it along when the time comes.',
  },
  {
    id: 'fun-sock-drawer-chaos',
    category: 'fun',
    title: 'Sock drawer chaos',
    body: 'Nobody’s sock drawer is tidy. If yours is, you’re either lying, retired, or secretly the chosen one.',
  },
  {
    id: 'fun-pyjamas-have-feelings',
    category: 'fun',
    title: 'Pyjamas have feelings',
    body: 'Fold the pyjamas occasionally — they’ve carried you through the whole night and deserve a moment of dignity.',
  },
  {
    id: 'fun-toaster-philosophy',
    category: 'fun',
    title: 'Toaster philosophy',
    body: 'The toaster has only two moods: raw and tragedy. The correctly browned slice exists for approximately eleven seconds.',
  },
  {
    id: 'fun-accidental-nap',
    category: 'fun',
    title: 'The accidental nap',
    body: 'Accidental naps are the universe’s apology for Tuesdays. Accept them gracefully.',
  },
  {
    id: 'fun-printer-malice',
    category: 'fun',
    title: 'Printer malice',
    body: 'Printers can smell panic. The jam gets worse the more urgently you need the document.',
  },
  {
    id: 'fun-spoon-shortage',
    category: 'fun',
    title: 'The spoon shortage',
    body: 'There is a specific spoon in your kitchen that disappears for exactly one week every month. Science does not know why.',
  },
  {
    id: 'fun-ice-cube-supremacy',
    category: 'fun',
    title: 'Ice cube supremacy',
    body: 'The ice cube you need most is always behind the one you’d settle for. This is fine. It builds character.',
  },
  {
    id: 'fun-lost-pen-conspiracy',
    category: 'fun',
    title: 'The lost pen conspiracy',
    body: 'The pen you just had is in one of three places. You will check two of them.',
  },
  {
    id: 'fun-second-breakfast',
    category: 'fun',
    title: 'Second breakfast',
    body: 'Second breakfast isn’t a hobbit invention — it’s a lifestyle choice. Toast is forgiving.',
  },
  {
    id: 'fun-chair-becomes-yours',
    category: 'fun',
    title: 'The chair becomes yours',
    body: 'The chair you read in becomes yours within a week. Nobody else can sit in it the same way afterwards.',
  },
  {
    id: 'fun-fancy-mug-tuesday',
    category: 'fun',
    title: 'Fancy mug, ordinary Tuesday',
    body: 'Use the nice mug on a Tuesday. The occasion arrives by being noticed.',
  },
  {
    id: 'fun-password-rage',
    category: 'fun',
    title: 'Password rage',
    body: 'Every password manager loses one password a year. It is always the one you need in a hurry.',
  },
  {
    id: 'fun-mystery-charger',
    category: 'fun',
    title: 'The mystery charger',
    body: 'There is a charger in your house that fits nothing you own. Do not throw it away — its moment will come.',
  },
  {
    id: 'fun-weather-app-lies',
    category: 'fun',
    title: 'The weather app lies',
    body: 'The weather app is wrong often enough to be charming. Dress for yesterday’s forecast at your own risk.',
  },
  {
    id: 'fun-headphone-sonata',
    category: 'fun',
    title: 'Lost-headphone sonata',
    body: 'Headphones sense when you’re late. The tangle rate correlates precisely with urgency.',
  },
  {
    id: 'fun-notebook-near-kettle',
    category: 'fun',
    title: 'Notebook by the kettle',
    body: 'A good notebook will out-think you. Keep it near the kettle — that’s where the ideas live anyway.',
  },
  {
    id: 'fun-beans-on-the-nice-plate',
    category: 'fun',
    title: 'Beans, nice plate',
    body: 'Use the nice plate for beans on toast. Beans on toast on a nice plate is architecture.',
  },
  {
    id: 'fun-jam-down-toast',
    category: 'fun',
    title: 'Toast lands jam-down',
    body: 'Dropped toast lands jam-down. This is not a tragedy — it’s a physics tutorial served warm.',
  },
  {
    id: 'fun-honest-biscuit-tin',
    category: 'fun',
    title: 'The honest biscuit tin',
    body: 'An honest biscuit tin is half full of crumbs. The crumbs are a record of good decisions.',
  },
  {
    id: 'fun-scientific-nap',
    category: 'fun',
    title: 'Scientific napping',
    body: 'A ten-minute nap is a scientific intervention. Longer is a commitment; shorter is theatre.',
  },
  {
    id: 'fun-fridge-stare',
    category: 'fun',
    title: 'The fridge stare',
    body: 'The fridge stare is a form of quiet hope. You are asking the fridge to have become more interesting in the last five minutes.',
  },
  {
    id: 'fun-good-chair-small-throne',
    category: 'fun',
    title: 'A good chair',
    body: 'A good chair is a small throne. Treat it like one and it’ll return the favour at four in the afternoon.',
  },
  {
    id: 'fun-kettle-misread',
    category: 'fun',
    title: 'The misread kettle',
    body: 'Half the time the kettle wasn’t filled. The other half, it wasn’t plugged in. There is no third option.',
  },
  {
    id: 'fun-slippers-forever',
    category: 'fun',
    title: 'Slippers forever',
    body: 'Slippers outlast most relationships, several jobs, and at least one government. Choose carefully.',
  },
  {
    id: 'fun-chaotic-cupboards',
    category: 'fun',
    title: 'Chaotic cupboards, calm mind',
    body: 'Chaotic cupboards can coexist with a calm mind. The two are not actually related, despite what anyone says.',
  },
  {
    id: 'fun-dignified-sigh',
    category: 'fun',
    title: 'The dignified sigh',
    body: 'A dignified sigh at the right moment is the adult equivalent of a tantrum, and far more socially acceptable.',
  },
  {
    id: 'fun-rain-is-a-vibe',
    category: 'fun',
    title: 'Rain is a vibe',
    body: 'Rain is secretly a good day indoors with a book. Don’t tell the weather forecasters — they’d hate it.',
  },
  {
    id: 'fun-fridge-magnets',
    category: 'fun',
    title: 'Fridge magnets remember kindly',
    body: 'Every fridge magnet is a holiday that was more stressful than you remember. The magnet remembers only the nice bit.',
  },
  {
    id: 'fun-overwatered-plants',
    category: 'fun',
    title: 'Overwatered plants',
    body: 'The plant that dies loved. The one that lives was always going to. No need to feel personally responsible either way.',
  },
  {
    id: 'fun-remote-gravity',
    category: 'fun',
    title: 'Remote-control gravity',
    body: 'Remote controls obey a gravity all their own. The one you need is always on the cushion you aren’t sitting on.',
  },
  {
    id: 'fun-cold-toast-survives',
    category: 'fun',
    title: 'Cold toast survives',
    body: 'Cold toast is simply toast you were too busy to eat warm. It is still toast. Eat it with butter and dignity.',
  },
  {
    id: 'fun-final-biscuit',
    category: 'fun',
    title: 'The diplomat biscuit',
    body: 'There is always one biscuit nobody will take. It is the diplomat biscuit. Someone must eventually be brave.',
  },
  {
    id: 'fun-plant-pep-talks',
    category: 'fun',
    title: 'Plant pep talks',
    body: 'Plants grow better when talked to. Nobody has ever quite proven this, but nobody has ever quite disproven it either.',
  },
  {
    id: 'fun-emergency-pastry',
    category: 'fun',
    title: 'The emergency pastry',
    body: 'An emergency pastry is a legitimate expense. You will not be audited.',
  },
  {
    id: 'fun-sunday-sock',
    category: 'fun',
    title: 'The Sunday sock',
    body: 'There is always one Sunday sock. It is softer than the others. It knows.',
  },
  {
    id: 'fun-hoodie-therapy',
    category: 'fun',
    title: 'Hoodie therapy',
    body: 'Putting on a hoodie is a form of personal admin. The outer world takes it as a signal that you are no longer accepting applications.',
  },
  {
    id: 'fun-napkin-empire',
    category: 'fun',
    title: 'The napkin empire',
    body: 'The napkin drawer contains napkins from four weddings, two picnics and a Chinese takeaway. None will ever be used.',
  },
  {
    id: 'fun-duck-mug',
    category: 'fun',
    title: 'The duck mug',
    body: 'The mug shaped like a duck is objectively the best mug. Tea tastes better in it. We don’t know why.',
  },
  {
    id: 'fun-forgotten-errand',
    category: 'fun',
    title: 'The forgotten errand',
    body: 'Walking into a room and forgetting why is a free restart. Go back — the answer arrives in the kitchen.',
  },
] as const;
