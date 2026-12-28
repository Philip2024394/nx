/**
 * NEX Link Page — filename-based background classifier.
 *
 * Owner directive 2026-12-26: items like "crispy-chicken-wallpaper.png"
 * should land in a Food category, not a catch-all Business. Instead of
 * hard-coding a switch, we keep an ordered rule list: each rule is a
 * regex over the lowercase filename stem + a target category + optional
 * secondary tags. First-match wins. The catalogue generator runs each
 * on-disk filename through this classifier so new uploads get the right
 * category without manual curation.
 *
 * Rules are ordered **most-specific first**. A rule for "crispy-chicken"
 * must precede the generic "shop" rule, otherwise shop/* would swallow
 * everything. Adding a new NX vertical = append a few rules; existing
 * entries re-classify automatically next regen.
 *
 * All regex patterns are tested against the lowercased filename stem
 * (no extension, directory separators normalised to /). Patterns may
 * use alternation ("(foo|bar)") and wildcards.
 */

import { BACKGROUND_CATEGORY_IDS } from './categories.ts';

export interface ClassificationRule {
  /** Regex to match against lowercase filename stem (incl. source dir prefix). */
  pattern: RegExp;
  /** Primary category id — MUST exist in `BACKGROUND_CATEGORY_IDS`. */
  category: string;
  /** Optional secondary tags for cross-cutting surfacing. */
  tags?: readonly string[];
  /** Human note — surfaces in audit reports when debugging why X ended up in Y. */
  note?: string;
}

/**
 * Ordered rule list. First-match wins. Pattern matches against the
 * normalised stem like "shop/crispy-chicken-wallpaper" or
 * "library/celtic-sunset".
 */
export const CLASSIFICATION_RULES: ReadonlyArray<ClassificationRule> = [
  // ────────────────────────────────────────────────────────────── Food
  { pattern: /(crispy[-_]?chicken|pizza|burger|kebab|shawarma|donut|cake|coffee[-_]?shop|cafe|restaurant|bakery|bread|fast[-_]?food|sushi|noodle|ramen|food[-_]?grill|grill[-_]?house|bbq|barbecue|wine(?=[-_\d]|$)|beer|cocktail|smoothie)/i, category: 'food', note: 'direct food match' },
  { pattern: /(vitamin[-_]?fruit|vitamins?|fruit|vegetable|salad|juice|healthy[-_]?meal|food[-_]?grocery|grocery)/i, category: 'food', tags: ['lifestyle'], note: 'healthy food' },
  { pattern: /(food|meal|cuisine|snack|dessert|chef|kitchen[-_]?pro)/i, category: 'food' },

  // ───────────────────────────────────────────────────────────── Watches
  { pattern: /(watches?(?![-_]?(dog|out))|rolex|hendra[-_]?watch|timepiece|wristwatch|chronograph|luxury[-_]?watch|watch\d)/i, category: 'watches', tags: ['fashion', 'jewellery'], note: 'watches' },

  // ──────────────────────────────────────────────────────────── Jewellery
  { pattern: /(jewel+ery|ring[-_]?shop|necklace|diamond|gold[-_]?shop|silver[-_]?shop|gem|earring|bracelet)/i, category: 'jewellery', tags: ['fashion'] },

  // ──────────────────────────────────────────────────────── Construction
  // Placed BEFORE property so "building-company" / "building-supplies"
  // isn't swallowed by a property rule.
  { pattern: /(construction|contractor|builder|building[-_]?(company|supplies|work)|timber[-_]?frame|plastering|plasterers|handyman|renovation|carpenter|plumber|electrician[-_]?(shop|service)|tools?[-_]?trade)/i, category: 'construction', tags: ['services'] },

  // ──────────────────────────────────────────────────────────── Property
  { pattern: /(property|house[-_]?for|real[-_]?estate|apartment[-_]?sale|estate[-_]?agent|houses?|villa(?=[-_\d]|$))/i, category: 'property', note: 'property / real estate' },

  // ────────────────────────────────────────────────────────────── Rental
  // "tool-hire" is rental equipment, not construction services.
  { pattern: /(bike[-_]?rental|car[-_]?rental|scooter[-_]?rental|tool[-_]?hire|equipment[-_]?hire|rental|rent[-_]?(a|my)|hire[-_]?a|for[-_]?rent)/i, category: 'rental' },

  // ──────────────────────────────────────────────────────────── Fashion
  { pattern: /(fashion(?:[-_](mens|womens|beauty))?|boutique|clothing|dress[-_]?shop|t[-_]?shirt|sneaker|shoe[-_]?shop|handbag|designer[-_]?wear|nex[-_]?bag)/i, category: 'fashion' },

  // ───────────────────────────────────────────────────────────── Beauty
  { pattern: /(beauty|salon(?![-_]?car)|cosmetic|makeup|nail|spa(?![-_]?resort)|skincare|facial|massage)/i, category: 'beauty' },

  // ───────────────────────────────────────────────────────────── Barber
  { pattern: /(barber|haircut|hair[-_]?salon|hair[-_]?studio|shave)/i, category: 'barber', tags: ['beauty'] },

  // ────────────────────────────────────────────────────────── Automotive
  { pattern: /(car[-_]?(shop|dealer|service|wash|garage)|automotive|mechanic|tire|tyre|auto[-_]?repair|motor[-_]?sport|motorcycle|bike[-_]?shop)/i, category: 'automotive' },

  // ──────────────────────────────────────────────────────────── Fitness
  { pattern: /(fitness|gym|yoga|pilates|crossfit|workout|personal[-_]?trainer|martial[-_]?arts|boxing[-_]?gym|sports?[-_]?outdoors?)/i, category: 'fitness' },

  // ─────────────────────────────────────────────────────────────── Kids
  { pattern: /(teddy|toy[-_]?shop|kids|children|daycare|kindergarten|playground|baby[-_]?shop)/i, category: 'kids' },

  // ─────────────────────────────────────────────────────────────── Pets
  { pattern: /(pet[-_]?shop|dog[-_]?(groom|walk|trainer)|cat[-_]?(cafe|shop)|veterinary|vet[-_]?clinic|pets?)/i, category: 'pets' },

  // ────────────────────────────────────────────────────────────── Music
  { pattern: /(music|dj[-_]?|band|concert|guitar[-_]?shop|piano[-_]?lesson|studio[-_]?recording|producer)/i, category: 'music' },

  // ────────────────────────────────────────────────────────────── Travel
  { pattern: /(travel(?:[-_]luggage)?|tour|hotel|resort|airbnb|hostel|airline|flight|trip|adventure|safari|cruise|backpack|destination|vacation)/i, category: 'travel' },

  // ────────────────────────────────────────────────────────── Technology
  { pattern: /(tech|technology|software|startup|coding|developer|app[-_]?shop|phone[-_]?repair|computer|laptop|gadget|gaming[-_]?shop|crypto|ai[-_]|artificial[-_]intelligence|electronics?|mobile[-_]?(phones?|shop[-_]?now))/i, category: 'technology' },

  // ─────────────────────────────────────────────────────────── Furniture
  { pattern: /(furniture|sofa|chair[-_]?shop|interior[-_]?design|home[-_]?decor|carpet[-_]?shop|lamp[-_]?shop)/i, category: 'furniture' },

  // ─────────────────────────────────────────────────────────── Education
  { pattern: /(school|academy|university|college|course|tutor|training[-_]?center|language[-_]?school|education)/i, category: 'education' },

  // ─────────────────────────────────────────────────────────────── Events
  { pattern: /(wedding|event|party|conference|festival|catering|venue[-_]?hire|photographer)/i, category: 'events' },

  // ───────────────────────────────────────────────────────────── Services
  // Logistics/delivery/sale sits here.
  { pattern: /(ac[-_]?service|cleaning|laundry|delivery|courier|freight|logistics|global[-_]?cart|tailor|locksmith|lawyer|accountant|consultancy|agency|service[-_]?pro|repair[-_]?shop|joker[-_]?shop|lulu|best[-_]?deals|sale[-_]?best|shop[-_]?now|shopping[-_]?showcase)/i, category: 'services' },

  // ───────────────────────────────────────────────────────────── Nature
  { pattern: /(ocean|sea[-_]?|wave|beach|forest|mountain|sunset|sunrise|sky|cloud|lake|river|waterfall|aurora|coast|celtic|countryside|aerial|pink[-_]?dream)/i, category: 'nature' },

  // ─────────────────────────────────────────────────────────────── City
  { pattern: /(city|urban|street|skyline|downtown|metro|hollywood|neon[-_]?city|rooftop|new[-_]?york|london|tokyo|paris|skyscraper)/i, category: 'city' },

  // ─────────────────────────────────────────────────────────── Seasonal
  { pattern: /(christmas|xmas|winter[-_]?holiday|halloween|easter|valentine|new[-_]?year|summer[-_]?sale|back[-_]?to[-_]?school|black[-_]?friday|cyber[-_]?monday)/i, category: 'seasonal' },

  // ─────────────────────────────────────────────────────────── Abstract
  // Generic texture / theme / wallpaper filenames land here. Note the
  // explicit "elegant-cream-gold-wave" catches the stylised ambient
  // wallpapers in shop/ that aren't tied to any vertical.
  { pattern: /(gradient|pattern|texture|geometric|abstract|theme[-_]?\d+|free[-_]?chat[-_]?theme|wallpaper[-_]?\d|elegant[-_]?[a-z]+[-_]?(wave|glow|gold))/i, category: 'abstract', note: 'generic textures/themes' },

  // ────────────────────────────────── Business catch-all (lowest priority)
  { pattern: /(business|office|corporate|professional|logo[-_]?placeholder|generic[-_]?business|dynamic[-_]?nex|nex[-_]?shopping)/i, category: 'business' },
];

/**
 * Classify a filename stem against the ordered rule list.
 * Returns `{ category, tags }` from the first matching rule, or null
 * when nothing matches — callers decide the fallback (usually 'business'
 * for commercial-looking filenames, 'abstract' for everything else).
 */
export function classifyFilename(
  stem: string,
): { category: string; tags?: readonly string[]; note?: string } | null {
  const lowered = stem.toLowerCase();
  for (const rule of CLASSIFICATION_RULES) {
    if (rule.pattern.test(lowered)) {
      return { category: rule.category, tags: rule.tags, note: rule.note };
    }
  }
  return null;
}

/**
 * Validate every classification rule points at a registered category.
 * Called at module init time so regressions (e.g. typo of 'watchs')
 * fail loudly rather than silently losing items.
 */
export function assertRulesReferenceRegisteredCategories(): void {
  const known = new Set(BACKGROUND_CATEGORY_IDS);
  for (const rule of CLASSIFICATION_RULES) {
    if (!known.has(rule.category)) {
      throw new Error(`classification_rule_bad_category:${rule.category} — not in BACKGROUND_CATEGORY_REGISTRY`);
    }
    for (const t of rule.tags ?? []) {
      if (!known.has(t)) {
        throw new Error(`classification_rule_bad_tag:${t} — not in BACKGROUND_CATEGORY_REGISTRY`);
      }
    }
  }
}

assertRulesReferenceRegisteredCategories();
