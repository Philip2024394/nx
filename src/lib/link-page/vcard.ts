/**
 * NEX Link Page — vCard (RFC 6350 v3.0) generator.
 *
 * A vCard is a tiny self-contained file that phones and email clients
 * read as a "save contact" card. The public Link Page offers a "Save
 * contact" button; the button points at `/link/[slug]/vcard` which
 * streams a vCard built from the owner's Link Page header + any link
 * entries categorised as `contact` / `website` / `social`.
 *
 * Deliberate scope:
 *   - RFC 6350 v3.0 (widely supported — iOS, Android, Outlook, Gmail).
 *   - No photo bytes inlined. We include PHOTO as a `VALUE=URI` to the
 *     avatar URL. Inlining base64 would bloat the file and break the
 *     "fits in a text message" property of vCards.
 *   - No ADR;TYPE=WORK;... geocoding attempted. If the Link Page has a
 *     location label, we emit `NOTE: Location: <label>` only. A future
 *     pass can attach ADR+GEO once Pro-tier location is approved.
 *   - URL lines are emitted one per link — Phones treat each as a
 *     tappable action.
 *
 * Output is pure text with CRLF line endings per RFC 6350 §3.3. Lines
 * are folded at 75 octets — we fold conservatively at 73 bytes and
 * continue with a single space so no multibyte character is split
 * across the fold (vCard folding is byte-based but many parsers break
 * on split UTF-8 sequences).
 */
import type { LinkEntry, LinkPage } from './types.ts';

export interface VCardOptions {
  /** Fully qualified origin for relative URLs. e.g. 'https://nx.app' */
  origin: string;
  /** Resolved absolute avatar URL (if any). */
  avatarUrl: string | null;
}

/**
 * Build a vCard v3.0 document for the given Link Page. Returns a UTF-8
 * string ready to be served with `Content-Type: text/vcard;charset=utf-8`.
 */
export function buildLinkPageVCard(page: LinkPage, opts: VCardOptions): string {
  const lines: string[] = [];
  lines.push('BEGIN:VCARD');
  lines.push('VERSION:3.0');

  // FN (formatted name) is REQUIRED by RFC 6350 §6.2.1.
  const fn = sanitiseLine(page.displayName) || 'NEX User';
  lines.push(`FN:${escapeText(fn)}`);

  // N (name components) is required but has looser semantics — single
  // family-name component is accepted by every parser we've surveyed.
  lines.push(`N:${escapeText(fn)};;;;`);

  if (page.intro) {
    const title = sanitiseLine(page.intro).slice(0, 120);
    if (title) lines.push(`TITLE:${escapeText(title)}`);
  }

  // The public Link Page URL itself — always included as the first URL.
  if (page.publishedSlug) {
    const pageUrl = joinUrl(opts.origin, `/link/${page.publishedSlug}`);
    lines.push(`URL;TYPE=NEX Link Page:${pageUrl}`);
  }

  // Avatar as URI reference — see scope note above.
  if (opts.avatarUrl) {
    lines.push(`PHOTO;VALUE=URI:${opts.avatarUrl}`);
  }

  // Walk enabled links; emit URL / EMAIL / TEL as appropriate.
  for (const link of visibleLinks(page.links)) {
    emitLinkLine(link, lines);
  }

  if (page.locationLabel) {
    const label = sanitiseLine(page.locationLabel).slice(0, 200);
    if (label) lines.push(`NOTE:Location: ${escapeText(label)}`);
  } else if (page.description) {
    const desc = sanitiseLine(page.description).slice(0, 400);
    if (desc) lines.push(`NOTE:${escapeText(desc)}`);
  }

  lines.push('END:VCARD');

  // Join with CRLF, then fold long lines.
  const raw = lines.map(foldLine).join('\r\n') + '\r\n';
  return raw;
}

/**
 * Suggested filename for a Link Page vCard download. Returns a
 * filesystem-safe lowercase string ending in `.vcf`, bounded to 60
 * chars to stay well under the typical 255-char filename limit.
 */
export function vcardFilename(page: LinkPage): string {
  const base = page.publishedSlug ?? slugify(page.displayName) ?? 'nex-contact';
  return `${base.slice(0, 55)}.vcf`;
}

/* ------------------------------------------------------------------ */

function visibleLinks(links: LinkEntry[]): LinkEntry[] {
  return [...links].filter((l) => l.enabled).sort((a, b) => a.order - b.order);
}

/**
 * Decide whether the link becomes a URL / EMAIL / TEL line. Heuristics
 * match categories first (the owner's intent via the picker) and fall
 * back to URL scheme sniffing.
 */
function emitLinkLine(link: LinkEntry, out: string[]): void {
  const title = sanitiseLine(link.title);
  const raw = link.url.trim();

  // mailto: → EMAIL
  if (/^mailto:/i.test(raw)) {
    const addr = raw.slice('mailto:'.length).split('?')[0] ?? '';
    if (addr) {
      out.push(`EMAIL;TYPE=INTERNET:${escapeText(addr)}`);
      return;
    }
  }

  // tel:/sms: → TEL
  if (/^(tel|sms|whatsapp):/i.test(raw)) {
    const num = raw.replace(/^(tel|sms|whatsapp):/i, '').split('?')[0] ?? '';
    const cleaned = num.replace(/[^0-9+]/g, '');
    if (cleaned) {
      out.push(`TEL;TYPE=CELL,VOICE:${cleaned}`);
      return;
    }
  }

  // contact category + looks like email
  if (link.category === 'contact' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
    out.push(`EMAIL;TYPE=INTERNET:${escapeText(raw)}`);
    return;
  }

  // contact category + looks like phone
  if (link.category === 'contact' && /^[0-9+][0-9\s\-()]{5,}$/.test(raw)) {
    const cleaned = raw.replace(/[^0-9+]/g, '');
    out.push(`TEL;TYPE=CELL,VOICE:${cleaned}`);
    return;
  }

  // Default: URL line with the title as the TYPE hint.
  const safeTitle = title ? title.replace(/[^A-Za-z0-9_ ]/g, '').slice(0, 24) : '';
  const prefix = safeTitle ? `URL;TYPE=${safeTitle}:` : 'URL:';
  out.push(`${prefix}${raw}`);
}

/** Collapse whitespace; drop CR/LF so a user-pasted multiline input can't inject fake fields. */
function sanitiseLine(s: string | null | undefined): string {
  if (!s) return '';
  return s.replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

/** Escape per RFC 6350 §3.4: backslash, comma, semicolon, newline → \\ \, \; \n. */
function escapeText(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

/** Fold a line at ~73 bytes without splitting a UTF-8 sequence. */
function foldLine(line: string): string {
  const MAX = 73; // conservative — RFC allows 75
  const enc = new TextEncoder();
  const bytes = enc.encode(line);
  if (bytes.length <= 75) return line;

  const out: string[] = [];
  const dec = new TextDecoder();
  let start = 0;
  while (start < bytes.length) {
    let end = Math.min(start + MAX, bytes.length);
    // Pull `end` back until we're at a UTF-8 boundary.
    while (end < bytes.length && (bytes[end]! & 0b1100_0000) === 0b1000_0000) end--;
    const chunk = dec.decode(bytes.slice(start, end));
    out.push(start === 0 ? chunk : ' ' + chunk);
    start = end;
  }
  return out.join('\r\n');
}

function joinUrl(origin: string, path: string): string {
  const o = origin.replace(/\/+$/, '');
  const p = path.startsWith('/') ? path : '/' + path;
  return o + p;
}

function slugify(s: string | null | undefined): string | null {
  if (!s) return null;
  const out = s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return out || null;
}
