"use client";

/**
 * Thin client host for ShopBasicsEditor on the seller surface.
 * Owner-sealed 2026-12-29.
 *
 * Responsibilities:
 *   • Hold the saving/status UI state so the editor stays presentational.
 *   • Call PATCH /api/shop/settings with the complete profile body.
 *   • On success, re-seed the editor with the server-returned profile so
 *     normalised fields (pickup-fee cleared when free, dropped legacy
 *     day raw strings, stamped updatedAt) are reflected without a reload.
 */
import * as React from 'react';
import type { ShopProfile } from '@/lib/types';
import { ShopBasicsEditor } from '@/components/shop/ShopBasicsEditor';

export interface ShopSettingsFormProps {
  value: ShopProfile;
  isExistingProfile: boolean;
}

export default function ShopSettingsForm({
  value,
  isExistingProfile,
}: ShopSettingsFormProps): React.JSX.Element {
  const [current, setCurrent] = React.useState<ShopProfile>(value);
  const [saving, setSaving] = React.useState(false);
  const [status, setStatus] = React.useState<string | null>(null);

  const onSubmit = React.useCallback(async (next: ShopProfile) => {
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch('/api/shop/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as {
          error?: string;
          issues?: unknown;
        };
        setStatus(j.error ? `Error: ${j.error}` : 'Save failed');
        return;
      }
      const j = (await res.json()) as { shopProfile?: ShopProfile };
      if (j.shopProfile) {
        setCurrent(j.shopProfile);
      }
      setStatus('Saved');
    } catch (e) {
      setStatus(e instanceof Error ? `Error: ${e.message}` : 'Save failed');
    } finally {
      setSaving(false);
    }
  }, []);

  return (
    <ShopBasicsEditor
      value={current}
      isExistingProfile={isExistingProfile}
      onSubmit={onSubmit}
      saving={saving}
      status={status}
    />
  );
}
