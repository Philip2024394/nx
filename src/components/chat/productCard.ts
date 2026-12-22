/**
 * Pure parse/serialize logic for the [PRODUCT_CARD] message convention.
 * Extracted into a .ts module so node --test can import it without the
 * JSX transform. The ProductCardMessage.tsx renderer re-exports these
 * symbols so existing imports continue to resolve.
 */

export interface ProductCardPayload {
  id: string;
  title: string;
  priceMinor: number;
  currency: string;
  image?: string | null;
  shopUserId?: string | null;
}

export const PRODUCT_CARD_PREFIX = '[PRODUCT_CARD]';

export function parseProductCard(body: string): { payload: ProductCardPayload | null; text: string } {
  if (!body.startsWith(PRODUCT_CARD_PREFIX)) return { payload: null, text: body };
  const newlineIdx = body.indexOf('\n');
  const header = newlineIdx === -1 ? body : body.slice(0, newlineIdx);
  const rest = newlineIdx === -1 ? '' : body.slice(newlineIdx + 1);
  const jsonPart = header.slice(PRODUCT_CARD_PREFIX.length).trim();
  try {
    const parsed = JSON.parse(jsonPart) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return { payload: null, text: body };
    const p = parsed as Partial<ProductCardPayload>;
    if (typeof p.id !== 'string' || typeof p.title !== 'string' || typeof p.priceMinor !== 'number' || typeof p.currency !== 'string') {
      return { payload: null, text: body };
    }
    return {
      payload: {
        id: p.id,
        title: p.title.slice(0, 200),
        priceMinor: Math.max(0, Math.floor(p.priceMinor)),
        currency: p.currency.toUpperCase().slice(0, 4),
        image: typeof p.image === 'string' ? p.image : null,
        shopUserId: typeof p.shopUserId === 'string' ? p.shopUserId : null,
      },
      text: rest,
    };
  } catch {
    return { payload: null, text: body };
  }
}

export function serializeProductCard(payload: ProductCardPayload, text: string): string {
  return `${PRODUCT_CARD_PREFIX}${JSON.stringify(payload)}\n${text}`;
}
