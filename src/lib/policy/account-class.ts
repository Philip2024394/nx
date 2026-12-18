/**
 * Account classification for NEX cost-containment doctrine.
 *
 * Every user falls into exactly one account class. The class is derived
 * from the user's subscription — never from UI state, never from a
 * query-string flag, never from a client hint.
 *
 * - `free_personal`  — default. Zero paid subscription. Uses the free
 *                      allowance. Per the doctrine, their personal
 *                      content (messages, images, videos, calls) MUST
 *                      stay device-local or peer-to-peer; it MUST NOT
 *                      silently flow to any cloud business storage.
 * - `paid_shop`      — holds an active paid shop plan (UK or Asia).
 *                      Entitled to NEX-hosted business persistence
 *                      (products, catalogue, business records) within
 *                      the plan allowance.
 *
 * Important: being a "paid shop owner" does NOT upgrade their personal
 * messaging to cloud-backed persistence. The paid tier buys BUSINESS
 * storage, not unlimited personal cloud. Personal and business content
 * remain classification-separate even for paid accounts.
 */
import type { ShopSubscription } from '../types';

export type AccountClass = 'free_personal' | 'paid_shop';

/**
 * Classify a user from their subscription record. If the record is
 * missing, status is not `active`, or billing is not activated,
 * the user is `free_personal`. There is no partially-paid state —
 * either the plan is active with billing on, or they are free.
 */
export function classifyAccount(sub: ShopSubscription | null | undefined): AccountClass {
  if (!sub) return 'free_personal';
  if (sub.planId === 'free') return 'free_personal';
  if (sub.status !== 'active') return 'free_personal';
  if (!sub.billingActive) return 'free_personal';
  return 'paid_shop';
}
