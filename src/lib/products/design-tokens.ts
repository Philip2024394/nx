// src/lib/products/design-tokens.ts
//
// Design tokens for the ported product-system UI. Owner-authorised
// 2026-12-22 (NEX Complete Product System Port mandate). Sourced
// verbatim from the nexapp `src/lib/nex-native/design-tokens.ts`;
// path only was changed on the port.
//
// Canonical NEX font stack: Arial / Helvetica / sans-serif (owner
// re-sealed 2026-10-26). The typography hierarchy below is the one
// the ported product-create UI expects to consume.

export const NEX_FONT_SANS = "Arial, Helvetica, sans-serif";

export const NEX_TEXT_PAGE_TITLE = {
  fontSize: 24,
  fontWeight: 700,
  lineHeight: 1.25,
} as const;

export const NEX_TEXT_SECTION_HEADING = {
  fontSize: 20,
  fontWeight: 700,
  lineHeight: 1.3,
} as const;

export const NEX_TEXT_CARD_HEADING = {
  fontSize: 16,
  fontWeight: 600,
  lineHeight: 1.3,
} as const;

export const NEX_TEXT_BODY = {
  fontSize: 14,
  fontWeight: 400,
  lineHeight: 1.5,
} as const;

export const NEX_TEXT_BODY_SECONDARY = {
  fontSize: 13,
  fontWeight: 400,
  lineHeight: 1.5,
} as const;

export const NEX_TEXT_COMPACT = {
  fontSize: 12,
  fontWeight: 400,
  lineHeight: 1.45,
} as const;

export const NEX_TEXT_LABEL = {
  fontSize: 11,
  fontWeight: 600,
  lineHeight: 1.4,
  letterSpacing: "0.02em",
} as const;

export const NEX_TEXT_MICRO_LABEL = {
  fontSize: 10,
  fontWeight: 700,
  lineHeight: 1.35,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
} as const;

export const NEX_TEXT = {
  pageTitle: NEX_TEXT_PAGE_TITLE,
  sectionHeading: NEX_TEXT_SECTION_HEADING,
  cardHeading: NEX_TEXT_CARD_HEADING,
  body: NEX_TEXT_BODY,
  bodySecondary: NEX_TEXT_BODY_SECONDARY,
  compact: NEX_TEXT_COMPACT,
  label: NEX_TEXT_LABEL,
  microLabel: NEX_TEXT_MICRO_LABEL,
} as const;

export const NEX_PING_BADGE_HEADER_SIZE = 56;
