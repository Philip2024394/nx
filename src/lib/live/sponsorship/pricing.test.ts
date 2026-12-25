/**
 * NEX Live — pricing projection tests (owner-sealed 2026-12-24).
 *
 * Guards the projected-cost math and the honest-metric contract that
 * the pitch dashboard relies on. The signal the aggregator produces is
 * daily unique viewers per creator — projection output is labelled
 * accordingly; these tests never assume "interactions".
 *
 *   (p-a) rateCardCost(0) = 0 — no history, no sale, no charge.
 *   (p-b) rateCardCost(1)   = baseUsd (first block).
 *   (p-c) rateCardCost(100) = baseUsd (still first block at boundary).
 *   (p-d) rateCardCost(101) = baseUsd + blockUsd (second block opens).
 *   (p-e) rateCardCost(500) = baseUsd + 4 × blockUsd (5 blocks total).
 *   (p-f) rateCardCost(1000) = baseUsd + 9 × blockUsd (10 blocks).
 *   (p-g) rateCardCost(10_000) = baseUsd + 99 × blockUsd (100 blocks).
 *   (p-h) averageDailyUniqueViewers returns null for empty history.
 *   (p-i) averageDailyUniqueViewers computes mean from DailyViewPoint[].
 *   (p-j) projectCampaignCost returns ok:false reason:no_history when
 *         averageDailyUniqueViewers is null.
 *   (p-k) projectCampaignCost returns ok:true cost=0 when the creator
 *         has history but the recent window averaged zero views.
 *   (p-l) projectCampaignCost rounds projectedUniqueViewers to the
 *         nearest integer before applying the rate card.
 *   (p-m) projectCampaignCost stamps rateCardVersion from the rate card.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  averageDailyUniqueViewers,
  projectCampaignCost,
  rateCardCost,
} from './pricing.ts';
import { SPONSOR_CURRENT_RATE_CARD, SPONSOR_RATE_CARD_V1 } from './config.ts';
import type { DailyViewPoint } from './aggregator/daily-views.ts';

const RC = SPONSOR_CURRENT_RATE_CARD;

test('(p-a) rateCardCost(0) is 0', () => {
  assert.equal(rateCardCost(0), 0);
});

test('(p-b) rateCardCost(1) is baseUsd', () => {
  assert.equal(rateCardCost(1), RC.baseUsd);
});

test('(p-c) rateCardCost(blockSize) is baseUsd (first block, boundary)', () => {
  assert.equal(rateCardCost(RC.blockSize), RC.baseUsd);
});

test('(p-d) rateCardCost(blockSize + 1) opens the second block', () => {
  assert.equal(rateCardCost(RC.blockSize + 1), RC.baseUsd + RC.blockUsd);
});

test('(p-e) rateCardCost(500) = 5 blocks', () => {
  assert.equal(rateCardCost(500), RC.baseUsd + 4 * RC.blockUsd);
});

test('(p-f) rateCardCost(1000) = 10 blocks', () => {
  assert.equal(rateCardCost(1000), RC.baseUsd + 9 * RC.blockUsd);
});

test('(p-g) rateCardCost(10_000) = 100 blocks', () => {
  assert.equal(rateCardCost(10_000), RC.baseUsd + 99 * RC.blockUsd);
});

test('(p-h) averageDailyUniqueViewers returns null for empty history', () => {
  assert.equal(averageDailyUniqueViewers([]), null);
});

test('(p-i) averageDailyUniqueViewers computes the mean from DailyViewPoint[]', () => {
  const points: DailyViewPoint[] = [
    { date: '2026-12-01', uniqueViews: 10 },
    { date: '2026-12-02', uniqueViews: 20 },
    { date: '2026-12-03', uniqueViews: 30 },
  ];
  assert.equal(averageDailyUniqueViewers(points), 20);
});

test('(p-j) projectCampaignCost returns no_history when average is null', () => {
  const r = projectCampaignCost({
    averageDailyUniqueViewers: null,
    days: 30,
  });
  assert.equal(r.ok, false);
  if (r.ok === false) assert.equal(r.reason, 'no_history');
});

test('(p-k) projectCampaignCost returns cost=0 when creator has history but averages zero', () => {
  const r = projectCampaignCost({
    averageDailyUniqueViewers: 0,
    days: 30,
  });
  assert.equal(r.ok, true);
  if (r.ok === true) {
    assert.equal(r.projectedUniqueViewers, 0);
    assert.equal(r.costUsd, 0);
  }
});

test('(p-l) projectCampaignCost rounds projected unique viewers to an integer', () => {
  const r = projectCampaignCost({
    averageDailyUniqueViewers: 3.4,
    days: 10,
  });
  assert.equal(r.ok, true);
  if (r.ok === true) {
    // 3.4 * 10 = 34 → rounds to 34
    assert.equal(r.projectedUniqueViewers, 34);
    // 34 units → first block → baseUsd
    assert.equal(r.costUsd, RC.baseUsd);
  }
});

test('(p-m) projectCampaignCost stamps the rate-card version', () => {
  const r = projectCampaignCost({
    averageDailyUniqueViewers: 10,
    days: 10,
    rateCard: SPONSOR_RATE_CARD_V1,
  });
  assert.equal(r.ok, true);
  if (r.ok === true) assert.equal(r.rateCardVersion, SPONSOR_RATE_CARD_V1.version);
});
