/**
 * Payment Accounts — Zod validation schemas.
 *
 * Owner directive sealed 2026-12-30 (project_nx_payment_cards_and_move_
 * to_live.md). Shared between the owner CRUD endpoints under
 * /api/me/payment-accounts (Workstream A.3) and the chat send flow
 * under /api/messages/payment-card (Workstream A.4).
 *
 * Shape is kept narrow — the migration's DB-level CHECKs enforce the
 * same constraints, but the API boundary rejects malformed inputs
 * before any store work.
 */
import { z } from 'zod';

/** ISO 4217 — three uppercase letters. */
export const currencyCodeSchema = z
  .string()
  .regex(/^[A-Z]{3}$/, 'currency must be 3 uppercase letters');

/** ISO 3166-1 alpha-2 — two uppercase letters. */
export const countryIsoSchema = z
  .string()
  .regex(/^[A-Z]{2}$/, 'country must be 2 uppercase letters');

/** Free-form per-country field set. Keys 1..40 chars, values up to 200
 *  chars. Up to 12 keys — sufficient for every observed banking format
 *  (IBAN + BIC + holder + bank + branch + extras). */
export const accountDetailsSchema = z
  .record(z.string().min(1).max(40), z.string().min(1).max(200))
  .refine((r) => Object.keys(r).length <= 12, {
    message: 'accountDetails: at most 12 fields',
  });

/** POST /api/me/payment-accounts — create. */
export const createPaymentAccountSchema = z.object({
  label: z.string().min(1).max(80),
  currency: currencyCodeSchema,
  countryIso: countryIsoSchema,
  holderName: z.string().min(1).max(120),
  bankName: z.string().min(1).max(120),
  accountDetails: accountDetailsSchema,
  qrAssetId: z.string().max(200).nullable().optional(),
  isDefaultForCurrency: z.boolean(),
});

/** PATCH /api/me/payment-accounts/[id] — partial update. */
export const updatePaymentAccountSchema = createPaymentAccountSchema
  .partial()
  .refine((o) => Object.keys(o).length > 0, {
    message: 'patch body must contain at least one field',
  });

/** POST /api/messages/payment-card — send a card into a conversation. */
export const sendPaymentCardSchema = z.object({
  conversationId: z.string().min(1).max(200),
  paymentAccountId: z.string().min(1).max(200),
  body: z.string().max(2000).optional(),
  clientMessageId: z.string().min(1).max(200).optional(),
});

export type CreatePaymentAccountInput = z.infer<typeof createPaymentAccountSchema>;
export type UpdatePaymentAccountInput = z.infer<typeof updatePaymentAccountSchema>;
export type SendPaymentCardInput = z.infer<typeof sendPaymentCardSchema>;
