/**
 * src/lib/menu/actions.ts
 *
 * Server actions that back the in-container MenuPage overlay inside
 * `PersonalDestination`. Each action resolves the current visitor on
 * the server via `getOrCreateVisitor()` — no client-supplied identifier
 * is accepted, and the shape of every return value mirrors the
 * composition that the corresponding standalone route (/me, /inbox,
 * /packages) already uses. This keeps the in-container experience a
 * faithful alias of the live routes without duplicating business logic.
 *
 * Authorisation boundary (owner-sealed 2026-12-19): each action
 * authenticates independently; none accepts a client-provided visitor
 * id or any other identity hint. A forged request for a different
 * user's data silently resolves back to the caller's own session.
 */
'use server';

import { getOrCreateVisitor } from '@/lib/session/session';
import {
  getSubscription,
  getUser,
  listInbox,
  listMessages,
  listProductsByShop,
} from '@/lib/data/store';
import { SHOP_PLANS } from '@/lib/plans';
import { resolveEntitlement } from '@/lib/billing/entitlement';
import { resolveBillingMarket, type MarketResolution } from '@/lib/billing/market';
import {
  listDoorKnockerPackages,
  type DoorKnockerPackage,
} from '@/lib/door-knocker/pricing';
import type { NexUser, ShopSubscription, ShopPlan, Product } from '@/lib/types';

/**
 * Account menu-page loader. Mirrors `/me` route composition at
 * `src/app/me/page.tsx`. Returns everything the existing `AccountClient`
 * consumes plus the shop-plan metadata the standalone route renders
 * alongside it, so a future consumer can display the full `/me` body
 * without a second round trip.
 */
export async function loadMenuAccount(): Promise<{
  user: NexUser;
  isClaimed: boolean;
  products: Product[];
  subscription: ShopSubscription | null;
  plan: ShopPlan;
}> {
  const me = await getOrCreateVisitor();
  const isClaimed = me.state === 'claimed';
  const products = isClaimed ? await listProductsByShop(me.id) : [];
  const subscription = isClaimed ? await getSubscription(me.id) : null;
  const plan = subscription ? SHOP_PLANS[subscription.planId] : SHOP_PLANS.free;
  return { user: me, isClaimed, products, subscription, plan };
}

/**
 * Inbox menu-page loader. Mirrors `/inbox` route composition at
 * `src/app/inbox/page.tsx` — same conversation + visitor + messages
 * hydration, same row shape, so the existing `InboxClient` renders
 * without a prop-shape change.
 */
export type InboxMenuRow = {
  conversation: Awaited<ReturnType<typeof listInbox>>[number];
  visitor: { nexId: string; displayName: string; state: string } | null;
  messages: {
    id: string;
    senderUserId: string;
    body: string;
    createdAt: string;
  }[];
};

export async function loadMenuInbox(): Promise<{
  me: { id: string; nexId: string; displayName: string; state: string };
  rows: InboxMenuRow[];
}> {
  const me = await getOrCreateVisitor();
  const conversations = await listInbox(me.id);
  const rows = await Promise.all(
    conversations.map(async (c) => {
      const visitor = await getUser(c.visitorUserId);
      const messages = await listMessages(c.id);
      return {
        conversation: c,
        visitor: visitor
          ? {
              nexId: visitor.nexId,
              displayName: visitor.displayName,
              state: visitor.state,
            }
          : null,
        messages: messages.map((m) => ({
          id: m.id,
          senderUserId: m.senderUserId,
          body: m.body,
          createdAt: m.createdAt,
        })),
      };
    })
  );
  return {
    me: {
      id: me.id,
      nexId: me.nexId,
      displayName: me.displayName,
      state: me.state,
    },
    rows,
  };
}

/**
 * Packages menu-page loader. Mirrors `/packages` route composition at
 * `src/app/packages/page.tsx`. Guests are flagged via `isGuest` so the
 * caller can surface the Claim CTA instead of redirecting — in-container
 * redirection would break the "stay inside the chassis" rule.
 */
export async function loadMenuPackages(): Promise<{
  me: NexUser;
  isGuest: boolean;
  entitlement: Awaited<ReturnType<typeof resolveEntitlement>> | null;
  market: MarketResolution | null;
  packages: readonly DoorKnockerPackage[];
}> {
  const me = await getOrCreateVisitor();
  const isGuest = me.state === 'guest';
  const entitlement = isGuest ? null : await resolveEntitlement(me);
  const market = isGuest ? null : await resolveBillingMarket(me);
  const packages = listDoorKnockerPackages();
  return { me, isGuest, entitlement, market, packages };
}
