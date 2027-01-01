/**
 * GET  /api/link-page        — fetch the caller's Link Page (create on demand).
 * PATCH /api/link-page       — patch header/profile/theme.
 *
 * v5.2 scope changes vs prior:
 *   - `state !== 'claimed'` gate removed. Guests can create and
 *     personalise before claim (Create-First doctrine). Publish /
 *     unpublish still require a claimed identity.
 *   - Monotonic client-sequence CAS: body may carry `clientSeq`;
 *     stale writes return 409 `stale_write` + echo so the client
 *     re-seeds without data loss.
 *   - Partitioned audit emit on success / rate-limit / stale.
 *   - Persistent daily write-op bucket per session (defence in depth
 *     over the process-local `allow()` rate limiter).
 *   - `runtime = 'nodejs'` pinned — these routes depend on `node:fs`
 *     via the data stores and must never run on Edge.
 *
 * Identity is ALWAYS server-resolved from the session cookie. Never
 * accept `ownerUserId` in the request body — a hostile caller could
 * otherwise read or mutate a different owner's page.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import {
  consumeClientSeq,
  ensureLoaded,
  getLinkPageByOwner,
  getOrCreateLinkPage,
  sweepExpiredLinkPageDrafts,
  updateLinkPage,
} from '@/lib/link-page/store';
import {
  validateAvatarOverride,
  validateBackgroundChoice,
  validateBookingAvailability,
  validateButtonColor,
  validateButtonEffect,
  validateButtonColorShade,
  validateButtonAnimation,
  validateLogoKind,
  validateHero,
  validateContactActions,
  validateDescription,
  validateDisplayName,
  validateEcosystemBadges,
  validateEnquiryForm,
  validateFeaturedLinkId,
  validateFontFamily,
  validateFontScale,
  validateGalleryPatch,
  validateIntro,
  validateLinkLayout,
  validateLocation,
  validateLocationLabel,
  validateProductShowcase,
  validateSocialFooter,
  validateTestimonialsPatch,
} from '@/lib/link-page/validation';
import { isLinkLayoutAllowed } from '@/lib/link-page/layouts';
import { isButtonEffectAllowed, isButtonAnimationAllowed } from '@/lib/link-page/button-palette';
import { isLocationAllowed } from '@/lib/link-page/location';
import { isBackgroundLibraryEnabled } from '@/lib/link-page/backgrounds/flag';
import { markReplaced } from '@/lib/link-page/backgrounds/uploads/lifecycle';
import { getDefaultUploadLedger } from '@/lib/link-page/backgrounds/uploads/ledger';
import { getThemeDefinition, isThemeAllowed } from '@/lib/link-page/themes';
import { linkPageTierForOwner } from '@/lib/link-page/entitlement';
import { loadLinkPageTierForOwner } from '@/lib/link-page/entitlement.server';
import { getSession } from '@/lib/data/store';
import { tryConsumeWriteOp } from '@/lib/session/write-bucket';
import {
  emitLinkPageOperation,
  emitLinkPageRateLimit,
  emitLinkPageStaleWrite,
} from '@/lib/link-page/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  await ensureLoaded();
  const { visitor: me } = await getOrCreateVisitorWithSid();
  // Hydrate the per-owner entitlement tier before any tier-gated read.
  await loadLinkPageTierForOwner(me.id);
  sweepExpiredLinkPageDrafts(me.displayName ?? 'Your NEX page');
  const page = getOrCreateLinkPage({
    ownerUserId: me.id,
    displayName: me.displayName ?? 'Your NEX page',
  });
  return NextResponse.json({ ok: true, page });
}

export async function PATCH(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }
  await ensureLoaded();
  const { visitor: me, sid } = await getOrCreateVisitorWithSid();
  if (!sid) return NextResponse.json({ error: 'no_session' }, { status: 401 });
  // Hydrate the entitlement tier so the downstream synchronous
  // `linkPageTierForOwner` + `isLinkLayoutAllowed` + `isThemeAllowed`
  // see the owner's real tier, not the fail-closed default.
  await loadLinkPageTierForOwner(me.id);
  sweepExpiredLinkPageDrafts(me.displayName ?? 'Your NEX page');

  if (!allow(`link_page_patch:${me.id}`, 30, 60_000)) {
    void emitLinkPageRateLimit({ sid, ownerUserId: me.id, rateLimitKey: 'patch_header' });
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }
  const session = await getSession(sid);
  if (session) {
    const bucket = tryConsumeWriteOp(session);
    if (!bucket.accepted) {
      void emitLinkPageRateLimit({ sid, ownerUserId: me.id, rateLimitKey: 'daily_write_cap' });
      return NextResponse.json({ error: 'daily_cap_reached', cap: bucket.cap }, { status: 429 });
    }
  }

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const body = (json ?? {}) as Record<string, unknown>;

  const clientSeqRaw = body.clientSeq;
  const clientSeq = typeof clientSeqRaw === 'number' ? clientSeqRaw : undefined;

  // Each field is validated independently so a single bad input doesn't
  // reject an otherwise-valid patch.
  const patch: Parameters<typeof updateLinkPage>[1] = {};

  if ('displayName' in body) {
    const r = validateDisplayName(body.displayName);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.displayName = r.value;
  }
  if ('intro' in body) {
    const r = validateIntro(body.intro);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.intro = r.value;
  }
  if ('description' in body) {
    const r = validateDescription(body.description);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.description = r.value;
  }
  if ('locationLabel' in body) {
    const r = validateLocationLabel(body.locationLabel);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.locationLabel = r.value;
  }
  if ('avatarOverride' in body) {
    const r = validateAvatarOverride(body.avatarOverride);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.avatarOverride = r.value;
  }
  if ('background' in body) {
    if (!isBackgroundLibraryEnabled()) {
      return NextResponse.json({ error: 'background_feature_disabled' }, { status: 403 });
    }
    const r = validateBackgroundChoice(body.background);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.background = r.value;
  }
  if ('fontFamily' in body) {
    const r = validateFontFamily(body.fontFamily);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.fontFamily = r.value;
  }
  if ('fontScale' in body) {
    const r = validateFontScale(body.fontScale);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.fontScale = r.value;
  }
  if ('linkLayout' in body) {
    const r = validateLinkLayout(body.linkLayout);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    // Entitlement gate: a paid layout requires the matching tier. Clears
    // (null) are always accepted so an owner can downgrade to 'stack'.
    if (r.value !== null) {
      const tier = linkPageTierForOwner(me.id);
      if (!isLinkLayoutAllowed(r.value, tier)) {
        return NextResponse.json(
          { error: 'layout_locked', layout: r.value, tier },
          { status: 403 },
        );
      }
    }
    patch.linkLayout = r.value;
  }
  if ('buttonColor' in body) {
    const r = validateButtonColor(body.buttonColor);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    // Colour has NO entitlement gate per owner directive 2026-12-26 —
    // every colour is available on every tier. Only the 3D effect is
    // gated, and it is a separate field.
    patch.buttonColor = r.value;
  }
  if ('buttonEffect' in body) {
    const r = validateButtonEffect(body.buttonEffect);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    // Entitlement gate: 3D effects (raised / deep / glow) require
    // Creator+. Clears (null) and 'flat' are always accepted so an
    // owner can downgrade to flat without hitting the gate.
    if (r.value !== null && r.value !== 'flat') {
      const tier = linkPageTierForOwner(me.id);
      if (!isButtonEffectAllowed(r.value, tier)) {
        return NextResponse.json(
          { error: 'button_effect_locked', effect: r.value, tier },
          { status: 403 },
        );
      }
    }
    patch.buttonEffect = r.value;
  }
  if ('buttonColorShade' in body) {
    // Brightness shade — free on every tier per owner directive
    // 2026-12-30 ("all colours are free"). Only shape + range are
    // validated here.
    const r = validateButtonColorShade(body.buttonColorShade);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.buttonColorShade = r.value;
  }
  if ('buttonAnimation' in body) {
    const r = validateButtonAnimation(body.buttonAnimation);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    // Entitlement gate: 'dance' / 'wiggle' / 'shake' require Creator+.
    // 'none' and the subtle free animations are always accepted.
    if (r.value !== null && r.value !== 'none') {
      const tier = linkPageTierForOwner(me.id);
      if (!isButtonAnimationAllowed(r.value, tier)) {
        return NextResponse.json(
          { error: 'button_animation_locked', animation: r.value, tier },
          { status: 403 },
        );
      }
    }
    patch.buttonAnimation = r.value;
  }
  if ('logoKind' in body) {
    const r = validateLogoKind(body.logoKind);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.logoKind = r.value;
  }
  if ('hero' in body) {
    const r = validateHero(body.hero);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    // Hero media is free on every tier for now (owner directive
    // 2026-12-30 did not mark it paid). If the pricing decision later
    // promotes hero-video to Pro+, gate here with isHeroAllowed().
    patch.hero = r.value;
  }
  if ('primaryLocation' in body) {
    const r = validateLocation(body.primaryLocation);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    // Entitlement gate: a saved Location requires Business+ tier. Clears
    // (null) are always accepted so an owner downgrading can remove the
    // location without hitting the gate.
    if (r.value !== null) {
      const tier = linkPageTierForOwner(me.id);
      if (!isLocationAllowed(tier)) {
        return NextResponse.json(
          { error: 'location_locked', tier },
          { status: 403 },
        );
      }
    }
    patch.primaryLocation = r.value;
  }
  if ('featuredLinkId' in body) {
    const r = validateFeaturedLinkId(body.featuredLinkId);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    // Ownership check: when setting a non-null id, verify it belongs to
    // THIS owner's own links. A hostile caller could otherwise point
    // their featured slot at a stranger's link id — the public renderer
    // only renders ids from the same page's `links` array so this is
    // defence in depth, not a security-critical gate, but it ensures the
    // 400 error is explicit instead of silently storing a bad reference.
    if (r.value !== null) {
      const current = getLinkPageByOwner(me.id);
      const owned = current?.links.some((l) => l.id === r.value) ?? false;
      if (!owned) {
        return NextResponse.json({ error: 'featured_link_id_not_found' }, { status: 400 });
      }
    }
    patch.featuredLinkId = r.value;
  }
  if ('contactActions' in body) {
    const r = validateContactActions(body.contactActions);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.contactActions = r.value;
  }
  if ('bookingAvailability' in body) {
    const r = validateBookingAvailability(body.bookingAvailability);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.bookingAvailability = r.value;
  }
  if ('testimonials' in body) {
    const r = validateTestimonialsPatch(body.testimonials);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.testimonials = r.value;
  }
  if ('gallery' in body) {
    const r = validateGalleryPatch(body.gallery);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.gallery = r.value;
  }
  if ('enquiryForm' in body) {
    const r = validateEnquiryForm(body.enquiryForm);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.enquiryForm = r.value;
  }
  if ('ecosystemBadges' in body) {
    const r = validateEcosystemBadges(body.ecosystemBadges);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.ecosystemBadges = r.value;
  }
  if ('productShowcase' in body) {
    const r = validateProductShowcase(body.productShowcase);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    // No entitlement gate at write time — the public renderer collapses
    // the showcase to a free-tier limit at render time if the owner's
    // tier changes. All product refs come from the owner's own Shop,
    // which has its own ownership checks.
    patch.productShowcase = r.value;
  }
  if ('socialFooter' in body) {
    const r = validateSocialFooter(body.socialFooter);
    if (!r.ok) return NextResponse.json({ error: r.reason }, { status: 400 });
    patch.socialFooter = r.value;
  }
  if ('themeId' in body) {
    if (typeof body.themeId !== 'string') {
      return NextResponse.json({ error: 'theme_invalid' }, { status: 400 });
    }
    const resolvedId = getThemeDefinition(body.themeId).id;
    const tier = linkPageTierForOwner(me.id);
    if (!isThemeAllowed(resolvedId, tier)) {
      return NextResponse.json(
        { error: 'theme_locked', themeId: resolvedId, tier },
        { status: 403 },
      );
    }
    patch.themeId = resolvedId;
  }

  getOrCreateLinkPage({
    ownerUserId: me.id,
    displayName: me.displayName ?? 'Your NEX page',
  });

  const seqResult = consumeClientSeq(me.id, clientSeq);
  if (!seqResult.accepted) {
    const echo = getLinkPageByOwner(me.id);
    void emitLinkPageStaleWrite({
      sid,
      ownerUserId: me.id,
      incomingSeq: clientSeq ?? -1,
      currentSeq: seqResult.current,
    });
    return NextResponse.json(
      { error: 'stale_write', currentSeq: seqResult.current, page: echo },
      { status: 409 },
    );
  }

  // Upload lifecycle: if the previous background was an upload and the
  // owner is swapping to a different ref (or removing it), flip the
  // previous ledger row to 'replaced' so no orphan accumulates.
  if (patch.background !== undefined) {
    const prev = getLinkPageByOwner(me.id);
    const prevBg = prev?.background;
    const nextBg = patch.background;
    if (
      prevBg?.kind === 'upload' && prevBg.ref &&
      (nextBg.kind !== 'upload' || nextBg.ref !== prevBg.ref)
    ) {
      markReplaced(me.id, prevBg.ref, getDefaultUploadLedger());
    }
  }

  const updated = updateLinkPage(me.id, patch);
  if (!updated) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  void emitLinkPageOperation({ sid, ownerUserId: me.id, kind: 'patch_header', patch });
  return NextResponse.json({ ok: true, page: updated });
}
