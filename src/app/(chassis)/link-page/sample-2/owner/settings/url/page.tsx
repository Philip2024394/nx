/**
 * Sample 2 — Owner settings · App URL sub-page.
 *
 * Owns the URL slug. Requires a profile to exist (the required
 * business/owner/country fields are owned by the Shop setup page).
 * Guest visits are bounced back to the settings hub.
 */
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2Icon } from '@/lib/sample-2/Icons';
import { Sample2OwnerHeader } from '@/lib/sample-2/OwnerHeader';
import {
  SettingsSection,
  SettingsTextField,
} from '@/lib/sample-2/SettingsFormParts';
import {
  SAMPLE2_OWNER_LIMITS,
  loadSample2Owner,
  saveSample2Owner,
  slugifySample2Owner,
  validateSample2OwnerInput,
  type Sample2OwnerProfileInput,
  type Sample2OwnerValidationIssue,
} from '@/lib/sample-2/ownerStorage';

type IssueMap = Partial<Record<Sample2OwnerValidationIssue['field'], string>>;

function toInput(stored: ReturnType<typeof loadSample2Owner>): Sample2OwnerProfileInput | null {
  if (!stored) return null;
  return {
    businessName: stored.businessName,
    ownerName: stored.ownerName,
    email: stored.email,
    phone: stored.phone,
    address: { ...stored.address },
    about: stored.about,
    slug: stored.slug,
  };
}

function issuesToMap(issues: readonly Sample2OwnerValidationIssue[]): IssueMap {
  const map: IssueMap = {};
  for (const i of issues) map[i.field] = i.message;
  return map;
}

export default function Sample2OwnerSettingsUrlPage() {
  const router = useRouter();
  const [form, setForm] = useState<Sample2OwnerProfileInput | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [issues, setIssues] = useState<IssueMap>({});
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const stored = loadSample2Owner();
    const input = toInput(stored);
    setForm(input);
    setSlugTouched(
      !!stored && stored.slug !== slugifySample2Owner(stored.businessName),
    );
    setHydrated(true);
  }, []);

  if (hydrated && !form) {
    return (
      <Sample2BackgroundLayer scrim="strong">
        <div className="relative mx-auto flex max-w-sm flex-col gap-3 px-5 pb-6 pt-5">
          <Sample2OwnerHeader
            eyebrow="Settings"
            title="App URL"
            backHref="/link-page/sample-2/owner/settings"
            rightAction="home"
          />
          <div className="rounded-2xl bg-black/60 p-4 ring-1 ring-inset ring-orange-400/40 text-center">
            <div className="text-[12.5px] font-semibold text-white">
              Shop setup required
            </div>
            <p className="mt-1 text-[10.5px] leading-snug text-white/60">
              Complete your shop setup first so we have a business name to
              derive a URL slug from.
            </p>
            <Link
              href="/link-page/sample-2/owner/settings/shop"
              prefetch={false}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold text-white ring-1 ring-inset ring-orange-300/40 shadow-[0_6px_18px_rgba(255,120,30,0.4)]"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
              }}
            >
              Open Shop setup
              <span className="h-3 w-3">
                <Sample2Icon k="arrowRight" />
              </span>
            </Link>
          </div>
        </div>
      </Sample2BackgroundLayer>
    );
  }

  if (!form) return null;

  const derivedSlug = slugifySample2Owner(form.businessName);
  const effectiveSlug = slugTouched ? form.slug ?? '' : derivedSlug;

  function handleSave() {
    if (!form) return;
    const next: Sample2OwnerProfileInput = {
      ...form,
      slug: slugTouched ? (form.slug ?? '').trim() : '',
    };
    const found = validateSample2OwnerInput(next);
    if (found.length > 0) {
      setIssues(issuesToMap(found));
      setStatus('error');
      return;
    }
    try {
      saveSample2Owner(next);
      setIssues({});
      setStatus('saved');
    } catch {
      setStatus('error');
    }
  }

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex max-w-sm flex-col gap-3 px-5 pb-6 pt-5">
        <Sample2OwnerHeader
          eyebrow="Settings"
          title="App URL"
          backHref="/link-page/sample-2/owner/settings"
          rightAction="home"
        />

        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            handleSave();
          }}
        >
          <SettingsSection title="Public URL">
            <SettingsTextField
              label="Slug"
              placeholder={derivedSlug || 'sample-owner'}
              value={effectiveSlug}
              setValue={(v) => {
                setSlugTouched(true);
                setForm((p) => (p ? { ...p, slug: v } : p));
                setStatus('idle');
              }}
              max={SAMPLE2_OWNER_LIMITS.slugMax}
              error={issues.slug}
              hint={
                slugTouched
                  ? 'Lowercase letters, numbers and single hyphens only.'
                  : `Auto-derived from business name: ${derivedSlug || 'sample-owner'}`
              }
            />
            {slugTouched && (
              <button
                type="button"
                onClick={() => {
                  setSlugTouched(false);
                  setForm((p) => (p ? { ...p, slug: '' } : p));
                  setStatus('idle');
                }}
                className="self-start text-[10.5px] font-semibold text-orange-300 hover:text-orange-200"
              >
                Reset to auto-derived slug
              </button>
            )}
          </SettingsSection>

          {status === 'saved' && (
            <div className="rounded-xl bg-emerald-500/15 px-3 py-2 text-[11px] font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-400/40">
              Saved.
            </div>
          )}
          {status === 'error' && (
            <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-[11px] font-semibold text-rose-200 ring-1 ring-inset ring-rose-400/40">
              Please fix the highlighted field and try again.
            </div>
          )}

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-[12.5px] font-semibold text-white shadow-[0_8px_22px_rgba(255,120,30,0.45)] ring-1 ring-inset ring-orange-300/40 transition-transform active:scale-[0.98]"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
            }}
          >
            Save URL
            <span className="h-3.5 w-3.5">
              <Sample2Icon k="check" />
            </span>
          </button>

          <Link
            href="/link-page/sample-2/owner/settings"
            prefetch={false}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-black/55 px-4 py-2 text-[11.5px] font-semibold text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75 hover:text-white"
            onClick={(e) => {
              if (status === 'saved') {
                e.preventDefault();
                router.push('/link-page/sample-2/owner/settings');
              }
            }}
          >
            {status === 'saved' ? 'Back to settings' : 'Cancel'}
          </Link>
        </form>
      </div>
    </Sample2BackgroundLayer>
  );
}
