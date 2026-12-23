/**
 * NEX Live Sponsorship — read-side projections for the /me surfaces.
 *
 * Filters the live campaign store by advertiser or creator. Pure
 * reads — no state mutation.
 */

import { listCampaigns, listRenewalOffers } from '../store/index.ts';
import { BAND_LABEL, type SponsorshipBandId } from '../config.ts';
import { computeBand } from '../bands.ts';
import type { EarlyBirdCreatorCampaign, RenewalOffer } from '../types.ts';
import {
  getDemoCreator,
  getDemoAdvertiser,
  type DemoAdvertiser,
  type DemoCreator,
} from './catalog.ts';

export interface AdvertiserAgreementRow {
  readonly campaignId: string;
  readonly creatorId: string;
  readonly creatorDisplayName: string;
  readonly status: string;
  readonly lockedMonthlyRate: number;
  readonly lockedBand: SponsorshipBandId;
  readonly lockedBandLabel: string;
  readonly confirmedAt?: string;
  readonly expiresAt?: string;
  readonly lockExpiresAt: string;
  readonly currentBand: SponsorshipBandId;
  readonly currentBandLabel: string;
  readonly currentMonthlyRate: number;
  readonly renewalOffered: RenewalOffer | null;
}

export interface AdvertiserSponsorshipView {
  readonly advertiser: DemoAdvertiser;
  readonly agreements: readonly AdvertiserAgreementRow[];
}

export async function advertiserSponsorshipView(
  advertiserId: string,
): Promise<AdvertiserSponsorshipView | undefined> {
  const advertiser = await getDemoAdvertiser(advertiserId);
  if (!advertiser) return undefined;

  const [campaigns, offers] = await Promise.all([
    listCampaigns(),
    listRenewalOffers(),
  ]);
  const offerByCampaign = new Map(offers.map((o) => [o.forCampaignId, o]));

  const rows: AdvertiserAgreementRow[] = [];
  for (const c of campaigns) {
    if (c.kind !== 'early_bird_creator') continue;
    if (c.advertiserId !== advertiserId) continue;
    const creator = await getDemoCreator(c.creatorId);
    const currentBand = creator
      ? computeBand(creator.metrics)
      : { band: c.lock.lockedBand, monthlyRate: c.lock.lockedMonthlyRate };
    rows.push({
      campaignId: c.id,
      creatorId: c.creatorId,
      creatorDisplayName: creator?.displayName ?? c.creatorId,
      status: c.status,
      lockedMonthlyRate: c.lock.lockedMonthlyRate,
      lockedBand: c.lock.lockedBand,
      lockedBandLabel: BAND_LABEL[c.lock.lockedBand],
      confirmedAt: c.confirmedAt,
      expiresAt: c.expiresAt,
      lockExpiresAt: c.lock.lockExpiresAt,
      currentBand: currentBand.band,
      currentBandLabel: BAND_LABEL[currentBand.band],
      currentMonthlyRate: currentBand.monthlyRate,
      renewalOffered: offerByCampaign.get(c.id) ?? null,
    });
  }
  return { advertiser, agreements: rows };
}

export interface CreatorAgreementRow {
  readonly campaignId: string;
  readonly advertiserId: string;
  readonly advertiserDisplayName: string;
  readonly status: string;
  readonly lockedMonthlyRate: number;
  readonly lockedBand: SponsorshipBandId;
  readonly lockedBandLabel: string;
  readonly confirmedAt?: string;
  readonly expiresAt?: string;
  readonly lockExpiresAt: string;
}

export interface CreatorSponsorshipView {
  readonly creator: DemoCreator;
  readonly agreements: readonly CreatorAgreementRow[];
}

export async function creatorSponsorshipView(
  creatorId: string,
): Promise<CreatorSponsorshipView | undefined> {
  const creator = await getDemoCreator(creatorId);
  if (!creator) return undefined;

  const campaigns = await listCampaigns();
  const rows: CreatorAgreementRow[] = [];
  for (const c of campaigns) {
    if (c.kind !== 'early_bird_creator') continue;
    if (c.creatorId !== creatorId) continue;
    const advertiser = await getDemoAdvertiser(c.advertiserId);
    rows.push({
      campaignId: c.id,
      advertiserId: c.advertiserId,
      advertiserDisplayName: advertiser?.displayName ?? c.advertiserId,
      status: c.status,
      lockedMonthlyRate: c.lock.lockedMonthlyRate,
      lockedBand: c.lock.lockedBand,
      lockedBandLabel: BAND_LABEL[c.lock.lockedBand],
      confirmedAt: c.confirmedAt,
      expiresAt: c.expiresAt,
      lockExpiresAt: c.lock.lockExpiresAt,
    });
  }
  return { creator, agreements: rows };
}
