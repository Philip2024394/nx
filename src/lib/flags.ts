/** Tiny ISO-2 → emoji flag utility. */
export function flagEmoji(iso2: string | null | undefined): string {
  if (!iso2 || iso2.length !== 2) return '🌐';
  const A = 0x1f1e6;
  const codes = iso2.toUpperCase().split('').map((c) => A + (c.charCodeAt(0) - 65));
  return String.fromCodePoint(...codes);
}
