/**
 * Sample 2 — Owner settings · Shop setup sub-page.
 *
 * Owns business name, owner name, about, and address (the three
 * required-for-save fields all live here: businessName, ownerName,
 * address.country). This page is the first-time-setup gateway — the
 * other sub-pages are locked until a profile exists.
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
  SettingsTextArea,
  SettingsTextField,
} from '@/lib/sample-2/SettingsFormParts';
import {
  SAMPLE2_OWNER_LIMITS,
  loadSample2Owner,
  saveSample2Owner,
  validateSample2OwnerInput,
  type Sample2OwnerProfileInput,
  type Sample2OwnerValidationIssue,
} from '@/lib/sample-2/ownerStorage';

type IssueMap = Partial<Record<Sample2OwnerValidationIssue['field'], string>>;

function emptyInput(): Sample2OwnerProfileInput {
  return {
    businessName: '',
    ownerName: '',
    email: '',
    phone: '',
    address: { street: '', city: '', country: '' },
    about: '',
    slug: '',
  };
}

function toInput(
  stored: ReturnType<typeof loadSample2Owner>,
): Sample2OwnerProfileInput {
  if (!stored) return emptyInput();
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

export default function Sample2OwnerSettingsShopPage() {
  const router = useRouter();
  const [form, setForm] = useState<Sample2OwnerProfileInput>(emptyInput);
  const [issues, setIssues] = useState<IssueMap>({});
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');

  useEffect(() => {
    setForm(toInput(loadSample2Owner()));
  }, []);

  function updateAddress<K extends keyof Sample2OwnerProfileInput['address']>(
    key: K,
    value: string,
  ) {
    setForm((prev) => ({
      ...prev,
      address: { ...prev.address, [key]: value },
    }));
    setStatus('idle');
  }

  function handleSave() {
    const found = validateSample2OwnerInput(form);
    if (found.length > 0) {
      setIssues(issuesToMap(found));
      setStatus('error');
      return;
    }
    try {
      saveSample2Owner(form);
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
          title="Shop setup"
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
          <SettingsSection title="Business">
            <SettingsTextField
              label="Business name"
              placeholder="Scaffolders Example Co"
              value={form.businessName}
              setValue={(v) => {
                setForm((p) => ({ ...p, businessName: v }));
                setStatus('idle');
              }}
              max={SAMPLE2_OWNER_LIMITS.businessNameMax}
              error={issues.businessName}
            />
            <SettingsTextField
              label="Owner name"
              placeholder="Alex Carter"
              value={form.ownerName}
              setValue={(v) => {
                setForm((p) => ({ ...p, ownerName: v }));
                setStatus('idle');
              }}
              max={SAMPLE2_OWNER_LIMITS.ownerNameMax}
              error={issues.ownerName}
            />
            <SettingsTextArea
              label="About (optional)"
              placeholder="A short description of your shop…"
              value={form.about}
              setValue={(v) => {
                setForm((p) => ({ ...p, about: v }));
                setStatus('idle');
              }}
              max={SAMPLE2_OWNER_LIMITS.aboutMax}
              rows={3}
              error={issues.about}
            />
          </SettingsSection>

          <SettingsSection title="Address">
            <SettingsTextField
              label="Street"
              placeholder="1 Demo Street"
              value={form.address.street}
              setValue={(v) => updateAddress('street', v)}
              max={SAMPLE2_OWNER_LIMITS.streetMax}
              error={issues['address.street']}
            />
            <div className="grid grid-cols-2 gap-2">
              <SettingsTextField
                label="City"
                placeholder="Sample City"
                value={form.address.city}
                setValue={(v) => updateAddress('city', v)}
                max={SAMPLE2_OWNER_LIMITS.cityMax}
                error={issues['address.city']}
              />
              <SettingsTextField
                label="Country"
                placeholder="United Kingdom"
                value={form.address.country}
                setValue={(v) => updateAddress('country', v)}
                max={SAMPLE2_OWNER_LIMITS.countryMax}
                error={issues['address.country']}
              />
            </div>
          </SettingsSection>

          {status === 'saved' && (
            <div className="rounded-xl bg-emerald-500/15 px-3 py-2 text-[11px] font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-400/40">
              Saved. Your shop profile persists in this browser.
            </div>
          )}
          {status === 'error' && (
            <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-[11px] font-semibold text-rose-200 ring-1 ring-inset ring-rose-400/40">
              Please fix the highlighted fields and try again.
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
            Save shop setup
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
