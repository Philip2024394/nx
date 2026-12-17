/**
 * Country lookup table — ISO 3166-1 alpha-2 → display name + dial code.
 *
 * Scope: a pragmatic subset covering NEX's largest markets (UK, EU,
 * ASEAN) plus the English-speaking Americas and Oceania. Not every
 * country on earth — the editor is a <select>, not a geography quiz.
 * Add more rows as real users land in them.
 *
 * Why keep this local instead of pulling a package: the list is small,
 * static, and we need exactly three fields (code, name, dial). An npm
 * dep would multiply our install footprint for 1KB of data.
 *
 * Flags are rendered as regional-indicator emoji from the ISO code at
 * call sites — stored here only as the code so the data file stays
 * grep-friendly and locale-agnostic.
 */
export interface Country {
  /** ISO 3166-1 alpha-2, uppercase. */
  code: string;
  name: string;
  /** International dial prefix including the leading '+'. */
  dial: string;
}

export const COUNTRIES: Country[] = [
  { code: 'GB', name: 'United Kingdom', dial: '+44' },
  { code: 'ID', name: 'Indonesia',      dial: '+62' },
  { code: 'US', name: 'United States',  dial: '+1'  },
  { code: 'CA', name: 'Canada',         dial: '+1'  },
  { code: 'AU', name: 'Australia',      dial: '+61' },
  { code: 'NZ', name: 'New Zealand',    dial: '+64' },
  { code: 'IE', name: 'Ireland',        dial: '+353' },
  { code: 'FR', name: 'France',         dial: '+33' },
  { code: 'DE', name: 'Germany',        dial: '+49' },
  { code: 'ES', name: 'Spain',          dial: '+34' },
  { code: 'IT', name: 'Italy',          dial: '+39' },
  { code: 'NL', name: 'Netherlands',    dial: '+31' },
  { code: 'BE', name: 'Belgium',        dial: '+32' },
  { code: 'PT', name: 'Portugal',       dial: '+351' },
  { code: 'SE', name: 'Sweden',         dial: '+46' },
  { code: 'NO', name: 'Norway',         dial: '+47' },
  { code: 'DK', name: 'Denmark',        dial: '+45' },
  { code: 'FI', name: 'Finland',        dial: '+358' },
  { code: 'CH', name: 'Switzerland',    dial: '+41' },
  { code: 'AT', name: 'Austria',        dial: '+43' },
  { code: 'PL', name: 'Poland',         dial: '+48' },
  { code: 'CZ', name: 'Czechia',        dial: '+420' },
  { code: 'GR', name: 'Greece',         dial: '+30' },
  { code: 'TR', name: 'Türkiye',        dial: '+90' },
  { code: 'AE', name: 'United Arab Emirates', dial: '+971' },
  { code: 'SA', name: 'Saudi Arabia',   dial: '+966' },
  { code: 'IN', name: 'India',          dial: '+91' },
  { code: 'PK', name: 'Pakistan',       dial: '+92' },
  { code: 'BD', name: 'Bangladesh',     dial: '+880' },
  { code: 'LK', name: 'Sri Lanka',      dial: '+94' },
  { code: 'CN', name: 'China',          dial: '+86' },
  { code: 'JP', name: 'Japan',          dial: '+81' },
  { code: 'KR', name: 'South Korea',    dial: '+82' },
  { code: 'TW', name: 'Taiwan',         dial: '+886' },
  { code: 'HK', name: 'Hong Kong',      dial: '+852' },
  { code: 'SG', name: 'Singapore',      dial: '+65' },
  { code: 'MY', name: 'Malaysia',       dial: '+60' },
  { code: 'TH', name: 'Thailand',       dial: '+66' },
  { code: 'VN', name: 'Vietnam',        dial: '+84' },
  { code: 'PH', name: 'Philippines',    dial: '+63' },
  { code: 'KH', name: 'Cambodia',       dial: '+855' },
  { code: 'LA', name: 'Laos',           dial: '+856' },
  { code: 'MM', name: 'Myanmar',        dial: '+95' },
  { code: 'BN', name: 'Brunei',         dial: '+673' },
  { code: 'TL', name: 'Timor-Leste',    dial: '+670' },
  { code: 'ZA', name: 'South Africa',   dial: '+27' },
  { code: 'NG', name: 'Nigeria',        dial: '+234' },
  { code: 'KE', name: 'Kenya',          dial: '+254' },
  { code: 'EG', name: 'Egypt',          dial: '+20' },
  { code: 'MA', name: 'Morocco',        dial: '+212' },
  { code: 'BR', name: 'Brazil',         dial: '+55' },
  { code: 'MX', name: 'Mexico',         dial: '+52' },
  { code: 'AR', name: 'Argentina',      dial: '+54' },
  { code: 'CL', name: 'Chile',          dial: '+56' },
  { code: 'CO', name: 'Colombia',       dial: '+57' },
  { code: 'PE', name: 'Peru',           dial: '+51' },
];

const BY_CODE: Record<string, Country> = Object.fromEntries(
  COUNTRIES.map((c) => [c.code, c]),
);

export function findCountry(code: string | null | undefined): Country | null {
  if (!code) return null;
  return BY_CODE[code.toUpperCase()] ?? null;
}

/**
 * Render a 2-letter ISO code as the regional-indicator flag emoji.
 * Returns an empty string if the code is not a valid A–Z pair — flag
 * rendering is a nice-to-have, never a load-bearing failure mode.
 */
export function flagEmoji(code: string | null | undefined): string {
  if (!code || code.length !== 2) return '';
  const upper = code.toUpperCase();
  const a = upper.charCodeAt(0);
  const b = upper.charCodeAt(1);
  if (a < 65 || a > 90 || b < 65 || b > 90) return '';
  return String.fromCodePoint(0x1f1e6 + (a - 65)) + String.fromCodePoint(0x1f1e6 + (b - 65));
}
