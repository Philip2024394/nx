/**
 * POST /api/live/sponsorship/transition
 *
 * Single-endpoint state-machine driver. Body shape:
 *   { id: string, action: 'payment_settled' | 'moderation_approved'
 *       | 'moderation_rejected' | 'confirm' | 'cancel' }
 *
 * The compound confirmed gate is modeled by the explicit sequence of
 * `payment_settled` → `moderation_approved` → `confirm` transitions.
 * `confirm` runs the capacity check inside the serialized-write
 * critical section (safeguard 3 — transactional inventory).
 */
import { NextResponse } from 'next/server';
import {
  settlePayment,
  approveModeration,
  rejectModeration,
  confirmCampaign,
  cancelCampaign,
} from '@/lib/live/sponsorship/store';
import {
  CapacityExhaustedError,
  CampaignNotFoundError,
  InvalidTransitionError,
} from '@/lib/live/sponsorship/store/state-machine';
import { DemoModeDisabledError } from '@/lib/live/sponsorship/store/demo-guard';

export const dynamic = 'force-dynamic';

type Action =
  | 'payment_settled'
  | 'moderation_approved'
  | 'moderation_rejected'
  | 'confirm'
  | 'cancel';

const VALID_ACTIONS: readonly Action[] = [
  'payment_settled',
  'moderation_approved',
  'moderation_rejected',
  'confirm',
  'cancel',
];

export async function POST(req: Request) {
  let body: { id?: unknown; action?: unknown };
  try {
    body = (await req.json()) as { id?: unknown; action?: unknown };
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  if (typeof body.id !== 'string' || body.id.length === 0) {
    return NextResponse.json(
      { error: 'missing_id', detail: 'id must be a non-empty string' },
      { status: 400 },
    );
  }
  if (!VALID_ACTIONS.includes(body.action as Action)) {
    return NextResponse.json(
      {
        error: 'invalid_action',
        detail: `action must be one of: ${VALID_ACTIONS.join(', ')}`,
      },
      { status: 400 },
    );
  }

  const id = body.id;
  const action = body.action as Action;

  try {
    let campaign;
    switch (action) {
      case 'payment_settled':
        campaign = await settlePayment(id);
        break;
      case 'moderation_approved':
        campaign = await approveModeration(id);
        break;
      case 'moderation_rejected':
        campaign = await rejectModeration(id);
        break;
      case 'confirm':
        campaign = await confirmCampaign(id);
        break;
      case 'cancel':
        campaign = await cancelCampaign(id);
        break;
    }
    return NextResponse.json({ ok: true, campaign });
  } catch (err) {
    if (err instanceof DemoModeDisabledError) {
      return NextResponse.json(
        { error: 'demo_mode_disabled', detail: err.message },
        { status: 403 },
      );
    }
    if (err instanceof CapacityExhaustedError) {
      return NextResponse.json(
        { error: 'capacity_exhausted', scope: err.scope, detail: err.message },
        { status: 409 },
      );
    }
    if (err instanceof CampaignNotFoundError) {
      return NextResponse.json(
        { error: 'not_found', detail: err.message },
        { status: 404 },
      );
    }
    if (err instanceof InvalidTransitionError) {
      return NextResponse.json(
        {
          error: 'invalid_transition',
          from: err.from,
          to: err.to,
          detail: err.message,
        },
        { status: 409 },
      );
    }
    return NextResponse.json(
      {
        error: 'transition_failed',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 400 },
    );
  }
}
