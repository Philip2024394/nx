/**
 * Unit tests for the Hire intake builders used by both entry paths
 * into the shared NEX chat:
 *
 *   1. Advertised — from a gig the customer tapped (`Hire creator`).
 *   2. Custom     — from the Creator profile (`Discuss a different
 *                   project`), with an empty description because the
 *                   customer will describe in-chat.
 *
 * These are pure functions, so node:test alone is enough — no DOM, no
 * sessionStorage, no IndexedDB.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

const { DEMO_CREATOR_SERVICES } = await import('./creator-services.ts');
const {
  buildAdvertisedIntakeFromService,
  buildCustomIntakeForCreator,
} = await import('./hire-intake-builder.ts');
const { makeDemoConversationId } = await import('./conversation-id.ts');

test('makeDemoConversationId returns a namespaced id', () => {
  const id = makeDemoConversationId();
  assert.match(id, /^demo_conv_[a-z0-9]+$/i);
  // Two consecutive ids should differ.
  assert.notStrictEqual(id, makeDemoConversationId());
});

test('buildAdvertisedIntakeFromService — uses the chosen package', () => {
  const service = DEMO_CREATOR_SERVICES[0]!;
  const chosen = service.packages[0]!;
  const intake = buildAdvertisedIntakeFromService(service, chosen.id);

  assert.strictEqual(intake.brief.route, 'advertised');
  if (intake.brief.route !== 'advertised') return;
  assert.strictEqual(intake.brief.packageId, chosen.id);
  assert.strictEqual(intake.brief.notesToCreator, '');
  assert.deepStrictEqual(intake.brief.attachments, []);

  // Creator + service referral context is captured.
  assert.strictEqual(intake.creatorId, service.creator.id);
  assert.strictEqual(intake.creatorDisplayName, service.creator.displayName);
  assert.strictEqual(intake.creatorHandle, service.creator.handle);
  assert.strictEqual(intake.creatorRating, service.creator.rating);
  assert.strictEqual(intake.serviceId, service.product.id);
  assert.strictEqual(intake.serviceName, service.product.name);
  assert.strictEqual(intake.serviceTagline, service.creator.tagline);
  assert.strictEqual(intake.currency, service.product.currency);

  // Originating package is preserved for referral attribution.
  assert.strictEqual(intake.originatingPackageId, chosen.id);

  // Timestamp is a valid ISO date.
  assert.ok(!Number.isNaN(Date.parse(intake.createdAtISO)));
});

test('buildAdvertisedIntakeFromService — falls back to first package on unknown id', () => {
  const service = DEMO_CREATOR_SERVICES[0]!;
  const intake = buildAdvertisedIntakeFromService(service, 'pkg_does_not_exist');
  assert.strictEqual(intake.brief.route, 'advertised');
  if (intake.brief.route !== 'advertised') return;
  assert.strictEqual(intake.brief.packageId, service.packages[0]!.id);
});

test('buildCustomIntakeForCreator — empty description, open budget, no originating package', () => {
  const service = DEMO_CREATOR_SERVICES[0]!;
  const intake = buildCustomIntakeForCreator(service);

  assert.strictEqual(intake.brief.route, 'custom');
  if (intake.brief.route !== 'custom') return;

  // The signal that the customer will describe in-chat.
  assert.strictEqual(intake.brief.description, '');
  assert.strictEqual(intake.brief.budget.kind, 'open');
  assert.deepStrictEqual(intake.brief.attachments, []);

  // Creator association is preserved.
  assert.strictEqual(intake.creatorId, service.creator.id);
  assert.strictEqual(intake.creatorDisplayName, service.creator.displayName);
  assert.strictEqual(intake.currency, service.product.currency);

  // No originating package — the customer explicitly said "not this gig".
  assert.strictEqual(intake.originatingPackageId, undefined);

  // Service referral context is still captured so the chat can show
  // where the customer arrived from.
  assert.strictEqual(intake.serviceId, service.product.id);
  assert.strictEqual(intake.serviceName, service.product.name);
});

test('each entry path produces distinct briefs for the same creator', () => {
  const service = DEMO_CREATOR_SERVICES[0]!;
  const adv = buildAdvertisedIntakeFromService(service, service.packages[0]!.id);
  const cus = buildCustomIntakeForCreator(service);
  assert.strictEqual(adv.brief.route, 'advertised');
  assert.strictEqual(cus.brief.route, 'custom');
  // Same creator association, different conversation shape.
  assert.strictEqual(adv.creatorId, cus.creatorId);
});
