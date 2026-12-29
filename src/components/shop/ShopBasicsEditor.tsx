"use client";

/**
 * ShopBasicsEditor — shop-level setup surface.
 *
 * Owner-sealed 2026-12-29 (revised with owner corrections 1–4).
 *
 * One editor, one record (ShopProfile). Captures everything the
 * ProductEditor shouldn't have to ask for on every product:
 *   • Base currency the shop prices in.
 *   • Three INDEPENDENT delivery-method flags: local delivery,
 *     international shipping, pickup. A shop may offer any subset;
 *     none exclude any other (correction, 2026-12-29).
 *   • Home country + local scope (one flat price for the whole country,
 *     or per-city zones each with their own price + day min/max).
 *   • Export destination rows (country + price + day min/max).
 *   • Pickup — free or priced, with free-text notes.
 *
 * Consumers:
 *   • /hq/accounts/[id] → HQ staff editing on behalf of a managed shop.
 *   • /me/shop/settings → the seller editing their own shop.
 *
 * The component is fully controlled: it takes `value` + `onSubmit` and
 * does not persist anything itself. The parent decides which PATCH
 * endpoint to hit and what to do on success.
 *
 * Owner corrections applied:
 *  (1) Profile existence detection comes from the page loader via the
 *      `isExistingProfile` prop — NOT from inspecting updatedAt or
 *      currency values. On mount, when the prop is true, we treat
 *      baseCurrency as explicit so later country changes do not
 *      silently overwrite it.
 *  (2) Toggling a delivery method OFF hides its section but preserves
 *      the saved rows/fields — nothing is cleared until the owner
 *      explicitly removes an entry. The normaliser is consulted only
 *      on save; cross-prune is never applied here.
 *  (3) Legacy-raw day strings (preserved by the migrator under
 *      `deliveryDaysRaw`) surface as a yellow hint next to the
 *      min/max inputs so the owner can re-enter valid numbers; the
 *      raw sibling is dropped automatically once both numbers are set.
 *  (4) This component NEVER triggers persistence — the only write
 *      path is `onSubmit(draft)` when the owner clicks Save.
 */

import * as React from 'react';
import { COUNTRIES } from '@/lib/countries';
import type {
  Currency,
  ShopCityZone,
  ShopExportZone,
  ShopProfile,
} from '@/lib/types';
import {
  EMPTY_SHOP_PROFILE,
  suggestCurrencyForCountry,
} from '@/lib/shop/shop-profile-schema';

export { EMPTY_SHOP_PROFILE };

const CURRENCIES: Currency[] = ['GBP', 'USD', 'IDR', 'EUR'];

const EMPTY_CITY: ShopCityZone = {
  city: '',
  priceMajor: '',
  deliveryDaysMin: null,
  deliveryDaysMax: null,
};
const EMPTY_EXPORT: ShopExportZone = {
  iso: '',
  priceMajor: '',
  deliveryDaysMin: null,
  deliveryDaysMax: null,
};

export interface ShopBasicsEditorProps {
  /** Current ShopProfile — pass EMPTY_SHOP_PROFILE for first-time setup. */
  value: ShopProfile;
  /**
   * Whether the profile passed in `value` is an existing persisted
   * record. Supplied by the page loader from the authoritative
   * `user.shopProfile != null` check — never inferred from updatedAt
   * or any field value (correction 1).
   */
  isExistingProfile: boolean;
  /** Called with the next profile when the owner clicks Save. */
  onSubmit: (next: ShopProfile) => Promise<void> | void;
  /** Optional busy flag from the parent — disables the Save button. */
  saving?: boolean;
  /** Optional status string shown next to Save. */
  status?: string | null;
}

export function ShopBasicsEditor({
  value,
  isExistingProfile,
  onSubmit,
  saving,
  status,
}: ShopBasicsEditorProps): React.JSX.Element {
  // Seed draft and, on mount, lock in the "explicit currency" promise
  // for any existing profile so a later country change can't silently
  // overwrite the stored currency (correction 1). We do this inside
  // the initial useState — never in an effect that re-fires on prop
  // change — because the owner's later interactions set the flag.
  const [draft, setDraft] = React.useState<ShopProfile>(() => ({
    ...value,
    baseCurrencyIsExplicit: isExistingProfile
      ? true
      : value.baseCurrencyIsExplicit,
  }));

  // Re-sync when the parent re-fetches and passes a newer value. The
  // existing-profile lock is re-applied at this boundary too.
  const lastValueRef = React.useRef(value);
  React.useEffect(() => {
    if (lastValueRef.current !== value) {
      lastValueRef.current = value;
      setDraft({
        ...value,
        baseCurrencyIsExplicit: isExistingProfile
          ? true
          : value.baseCurrencyIsExplicit,
      });
    }
  }, [value, isExistingProfile]);

  const set = <K extends keyof ShopProfile>(k: K, v: ShopProfile[K]) =>
    setDraft((d) => ({ ...d, [k]: v }));

  // ───────────── Currency selection ─────────────
  // Country change: only auto-suggests when the owner has not already
  // chosen a currency deliberately (correction 1).
  const handleCountryChange = (iso: string | null) => {
    setDraft((d) => {
      const next: ShopProfile = { ...d, homeCountry: iso };
      if (!d.baseCurrencyIsExplicit) {
        next.baseCurrency = suggestCurrencyForCountry(iso);
      }
      return next;
    });
  };

  // Explicit currency pick — locks the flag.
  const handleCurrencyChange = (c: Currency) => {
    setDraft((d) => ({
      ...d,
      baseCurrency: c,
      baseCurrencyIsExplicit: true,
    }));
  };

  // ───────────── City-zone helpers ─────────────
  const addCity = () =>
    setDraft((d) => ({ ...d, cityZones: [...d.cityZones, { ...EMPTY_CITY }] }));
  const removeCity = (idx: number) =>
    setDraft((d) => ({
      ...d,
      cityZones: d.cityZones.filter((_, i) => i !== idx),
    }));
  const patchCity = (idx: number, patch: Partial<ShopCityZone>) =>
    setDraft((d) => {
      const rows = d.cityZones.slice();
      const row = rows[idx];
      if (!row) return d;
      rows[idx] = { ...row, ...patch };
      return { ...d, cityZones: rows };
    });

  // ───────────── Export-zone helpers ─────────────
  const addExport = () =>
    setDraft((d) => ({
      ...d,
      exportCountries: [...d.exportCountries, { ...EMPTY_EXPORT }],
    }));
  const removeExport = (idx: number) =>
    setDraft((d) => ({
      ...d,
      exportCountries: d.exportCountries.filter((_, i) => i !== idx),
    }));
  const patchExport = (idx: number, patch: Partial<ShopExportZone>) =>
    setDraft((d) => {
      const rows = d.exportCountries.slice();
      const row = rows[idx];
      if (!row) return d;
      rows[idx] = { ...row, ...patch };
      return { ...d, exportCountries: rows };
    });

  // Hide-don't-delete: visibility of each section is controlled by the
  // independent flags; the underlying rows/fields stay in `draft` so
  // disabling + re-enabling never loses data (correction 2).
  const showLocal = draft.offersLocalDelivery;
  const showExport = draft.offersInternationalShipping;
  const showPickupFields = draft.offersPickup;

  const canSubmit = Boolean(draft.baseCurrency) && !saving;

  const handleSave = async () => {
    // Only internal consistency is enforced locally — pickup fee is
    // cleared only when pickup is free. No cross-prune of disabled
    // sections. The server-side normaliser applies the same rule.
    const next: ShopProfile = {
      ...draft,
      pickupFeeMajor: draft.pickupIsFree ? null : draft.pickupFeeMajor,
    };
    await onSubmit(next);
  };

  // Helpers to format day inputs (null → '', number → string).
  const dayStr = (n: number | null): string => (n === null ? '' : String(n));
  const toDay = (s: string): number | null => {
    const t = s.trim();
    if (t === '') return null;
    if (!/^\d+$/.test(t)) return null;
    const n = Number(t);
    if (!Number.isFinite(n) || n < 0 || n > 365) return null;
    return n;
  };

  const currencyLabel = draft.baseCurrency;

  return (
    <div style={container}>
      <div style={header}>
        <div>
          <h3 style={title}>Shop basics</h3>
          <p style={subtitle}>
            Set once. Every NEW product you add uses these defaults for
            currency and delivery. Existing products are not changed.
          </p>
        </div>
        {draft.updatedAt ? (
          <span style={updatedAt}>
            Updated {new Date(draft.updatedAt).toLocaleString()}
          </span>
        ) : null}
      </div>

      {/* ───────── Currency ───────── */}
      <section style={section}>
        <label style={label}>
          Shop currency
          <select
            value={draft.baseCurrency}
            onChange={(e) => handleCurrencyChange(e.target.value as Currency)}
            style={input}
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <p style={help}>
          {draft.baseCurrencyIsExplicit
            ? 'Currency chosen. Changing the home country will not overwrite it.'
            : 'Currency is suggested from the home country until you deliberately pick one.'}
        </p>
      </section>

      {/* ───────── Where sold ───────── */}
      <section style={section}>
        <div style={fieldsetTitle}>Where does this shop sell?</div>
        <p style={help}>
          Pick any combination. Each option is independent — you can offer
          local delivery, international shipping and pickup all at once.
        </p>
        <label style={radioRow}>
          <input
            type="checkbox"
            checked={draft.offersLocalDelivery}
            onChange={(e) => set('offersLocalDelivery', e.target.checked)}
          />
          <span>Local delivery (inside the home country)</span>
        </label>
        <label style={radioRow}>
          <input
            type="checkbox"
            checked={draft.offersInternationalShipping}
            onChange={(e) =>
              set('offersInternationalShipping', e.target.checked)
            }
          />
          <span>International shipping</span>
        </label>
        <label style={radioRow}>
          <input
            type="checkbox"
            checked={draft.offersPickup}
            onChange={(e) => set('offersPickup', e.target.checked)}
          />
          <span>Customer collection / pickup</span>
        </label>
      </section>

      {/* ───────── Home country ───────── */}
      <section style={section}>
        <label style={label}>
          Home country
          <select
            value={draft.homeCountry ?? ''}
            onChange={(e) =>
              handleCountryChange(e.target.value ? e.target.value : null)
            }
            style={input}
          >
            <option value="">Select a country…</option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <p style={help}>
          Used to decide what counts as local vs international. Also seeds
          the shop currency the first time you set it.
        </p>
      </section>

      {/* ───────── Local delivery ───────── */}
      {showLocal && (
        <section style={section}>
          <div style={fieldsetTitle}>Local delivery</div>
          <label style={radioRow}>
            <input
              type="radio"
              name="localScope"
              checked={draft.localScope === 'all_country'}
              onChange={() => set('localScope', 'all_country')}
            />
            <span>One flat price covers the whole country</span>
          </label>
          <label style={radioRow}>
            <input
              type="radio"
              name="localScope"
              checked={draft.localScope === 'cities'}
              onChange={() => set('localScope', 'cities')}
            />
            <span>Different price per city / area</span>
          </label>

          {draft.localScope === 'all_country' && (
            <>
              <div style={rowGrid}>
                <label style={label}>
                  Flat delivery price ({currencyLabel})
                  <input
                    type="text"
                    inputMode="decimal"
                    value={draft.localFlatPriceMajor ?? ''}
                    onChange={(e) =>
                      set('localFlatPriceMajor', e.target.value)
                    }
                    placeholder="e.g. 4.50"
                    style={input}
                  />
                </label>
                <div style={rowGrid}>
                  <label style={label}>
                    Delivery days — min
                    <input
                      type="text"
                      inputMode="numeric"
                      value={dayStr(draft.localFlatDeliveryDaysMin)}
                      onChange={(e) =>
                        set('localFlatDeliveryDaysMin', toDay(e.target.value))
                      }
                      placeholder="e.g. 2"
                      style={input}
                    />
                  </label>
                  <label style={label}>
                    Delivery days — max
                    <input
                      type="text"
                      inputMode="numeric"
                      value={dayStr(draft.localFlatDeliveryDaysMax)}
                      onChange={(e) =>
                        set('localFlatDeliveryDaysMax', toDay(e.target.value))
                      }
                      placeholder="e.g. 3"
                      style={input}
                    />
                  </label>
                </div>
              </div>
              {draft.localFlatDeliveryDaysRaw ? (
                <p style={legacyHint}>
                  Legacy delivery time preserved from a previous entry:{' '}
                  <strong>“{draft.localFlatDeliveryDaysRaw}”</strong>. Enter
                  a minimum and maximum day count to replace it.
                </p>
              ) : null}
            </>
          )}

          {draft.localScope === 'cities' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {draft.cityZones.length === 0 ? (
                <p style={help}>
                  Add each city you deliver to and set its price + days.
                </p>
              ) : (
                draft.cityZones.map((row, i) => (
                  <div key={i} style={zoneColumn}>
                    <div style={zoneRow}>
                      <input
                        type="text"
                        value={row.city}
                        onChange={(e) =>
                          patchCity(i, { city: e.target.value.slice(0, 80) })
                        }
                        placeholder="City"
                        style={{ ...input, flex: 2 }}
                      />
                      <input
                        type="text"
                        inputMode="decimal"
                        value={row.priceMajor ?? ''}
                        onChange={(e) =>
                          patchCity(i, { priceMajor: e.target.value })
                        }
                        placeholder={`Price (${currencyLabel})`}
                        style={{ ...input, flex: 1 }}
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        value={dayStr(row.deliveryDaysMin)}
                        onChange={(e) =>
                          patchCity(i, { deliveryDaysMin: toDay(e.target.value) })
                        }
                        placeholder="Min days"
                        style={{ ...input, flex: 1 }}
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        value={dayStr(row.deliveryDaysMax)}
                        onChange={(e) =>
                          patchCity(i, { deliveryDaysMax: toDay(e.target.value) })
                        }
                        placeholder="Max days"
                        style={{ ...input, flex: 1 }}
                      />
                      <button
                        type="button"
                        onClick={() => removeCity(i)}
                        style={removeBtn}
                        aria-label={`Remove ${row.city || 'city row'}`}
                      >
                        ×
                      </button>
                    </div>
                    {row.deliveryDaysRaw ? (
                      <p style={legacyHint}>
                        Legacy delivery time preserved:{' '}
                        <strong>“{row.deliveryDaysRaw}”</strong>. Enter min
                        and max to replace it.
                      </p>
                    ) : null}
                  </div>
                ))
              )}
              <button type="button" onClick={addCity} style={addBtn}>
                + Add city
              </button>
            </div>
          )}
        </section>
      )}

      {/* ───────── International shipping ───────── */}
      {showExport && (
        <section style={section}>
          <div style={fieldsetTitle}>International shipping</div>
          {draft.exportCountries.length === 0 ? (
            <p style={help}>
              Add each country you ship to internationally. Each gets its own
              price and estimated delivery.
            </p>
          ) : (
            draft.exportCountries.map((row, i) => (
              <div key={i} style={zoneColumn}>
                <div style={zoneRow}>
                  <select
                    value={row.iso}
                    onChange={(e) => patchExport(i, { iso: e.target.value })}
                    style={{ ...input, flex: 2 }}
                  >
                    <option value="">Select country…</option>
                    {COUNTRIES.filter((c) => c.code !== draft.homeCountry).map(
                      (c) => (
                        <option key={c.code} value={c.code}>
                          {c.name}
                        </option>
                      ),
                    )}
                  </select>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={row.priceMajor ?? ''}
                    onChange={(e) =>
                      patchExport(i, { priceMajor: e.target.value })
                    }
                    placeholder={`Price (${currencyLabel})`}
                    style={{ ...input, flex: 1 }}
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={dayStr(row.deliveryDaysMin)}
                    onChange={(e) =>
                      patchExport(i, { deliveryDaysMin: toDay(e.target.value) })
                    }
                    placeholder="Min days"
                    style={{ ...input, flex: 1 }}
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={dayStr(row.deliveryDaysMax)}
                    onChange={(e) =>
                      patchExport(i, { deliveryDaysMax: toDay(e.target.value) })
                    }
                    placeholder="Max days"
                    style={{ ...input, flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => removeExport(i)}
                    style={removeBtn}
                    aria-label="Remove export row"
                  >
                    ×
                  </button>
                </div>
                {row.deliveryDaysRaw ? (
                  <p style={legacyHint}>
                    Legacy delivery time preserved:{' '}
                    <strong>“{row.deliveryDaysRaw}”</strong>. Enter min and
                    max to replace it.
                  </p>
                ) : null}
              </div>
            ))
          )}
          <button type="button" onClick={addExport} style={addBtn}>
            + Add export country
          </button>
        </section>
      )}

      {/* ───────── Pickup ───────── */}
      {showPickupFields && (
        <section style={section}>
          <div style={fieldsetTitle}>Customer collection / pickup</div>
          <label style={radioRow}>
            <input
              type="radio"
              name="pickupIsFree"
              checked={draft.pickupIsFree}
              onChange={() => set('pickupIsFree', true)}
            />
            <span>Pickup is free</span>
          </label>
          <label style={radioRow}>
            <input
              type="radio"
              name="pickupIsFree"
              checked={!draft.pickupIsFree}
              onChange={() => set('pickupIsFree', false)}
            />
            <span>Pickup has a fee</span>
          </label>
          {!draft.pickupIsFree && (
            <label style={label}>
              Pickup fee ({currencyLabel})
              <input
                type="text"
                inputMode="decimal"
                value={draft.pickupFeeMajor ?? ''}
                onChange={(e) => set('pickupFeeMajor', e.target.value)}
                placeholder="e.g. 1.00"
                style={input}
              />
            </label>
          )}
          <label style={label}>
            Pickup notes (optional)
            <textarea
              value={draft.pickupNotes ?? ''}
              onChange={(e) =>
                set('pickupNotes', e.target.value.slice(0, 500))
              }
              rows={2}
              placeholder="e.g. &ldquo;Collect from the workshop door, Tue–Sat 10:00–17:00.&rdquo;"
              style={{ ...input, resize: 'vertical' as const }}
            />
          </label>
        </section>
      )}

      {/* ───────── Save ───────── */}
      <div style={saveRow}>
        <button
          type="button"
          onClick={handleSave}
          disabled={!canSubmit}
          style={{ ...saveBtn, opacity: canSubmit ? 1 : 0.5 }}
        >
          {saving ? 'Saving…' : 'Save shop basics'}
        </button>
        {status ? <span style={statusText}>{status}</span> : null}
      </div>
    </div>
  );
}

// ─────────────────────────── styles ───────────────────────────
// Inline styles kept co-located with the HQ dashboard aesthetic
// (`HqAccountDetail.tsx`) so this component drops in without a theme
// sweep. Switch to Tailwind classes when we unify HQ styling.

const container: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  padding: 16,
  borderRadius: 10,
  background: '#0f172a',
  border: '1px solid #1e293b',
  color: '#e5e7eb',
  marginBottom: 20,
};

const header: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'flex-start',
  gap: 12,
};

const title: React.CSSProperties = {
  fontSize: 16,
  margin: 0,
  color: '#f3f4f6',
};

const subtitle: React.CSSProperties = {
  fontSize: 12,
  color: '#94a3b8',
  margin: '4px 0 0',
};

const updatedAt: React.CSSProperties = {
  fontSize: 11,
  color: '#64748b',
};

const section: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  paddingTop: 10,
  borderTop: '1px dashed #1e293b',
};

const fieldsetTitle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 600,
  color: '#cbd5f5',
};

const label: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  fontSize: 12,
  color: '#94a3b8',
};

const input: React.CSSProperties = {
  background: '#020617',
  border: '1px solid #1e293b',
  color: '#e5e7eb',
  borderRadius: 6,
  padding: '7px 10px',
  fontSize: 13,
  outline: 'none',
};

const help: React.CSSProperties = {
  fontSize: 11,
  color: '#64748b',
  margin: 0,
};

const legacyHint: React.CSSProperties = {
  fontSize: 11,
  color: '#facc15',
  background: '#1a1407',
  border: '1px solid #3f3f0a',
  borderRadius: 6,
  padding: '6px 8px',
  margin: 0,
};

const radioRow: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 13,
  color: '#e5e7eb',
};

const rowGrid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 10,
};

const zoneColumn: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
};

const zoneRow: React.CSSProperties = {
  display: 'flex',
  gap: 6,
  alignItems: 'center',
};

const removeBtn: React.CSSProperties = {
  width: 28,
  height: 28,
  borderRadius: 6,
  border: '1px solid #3f3f46',
  background: '#1f1f23',
  color: '#f87171',
  cursor: 'pointer',
  fontSize: 16,
  lineHeight: 1,
};

const addBtn: React.CSSProperties = {
  alignSelf: 'flex-start',
  background: '#1e293b',
  border: '1px solid #334155',
  color: '#cbd5f5',
  borderRadius: 6,
  padding: '6px 10px',
  fontSize: 12,
  cursor: 'pointer',
};

const saveRow: React.CSSProperties = {
  display: 'flex',
  gap: 10,
  alignItems: 'center',
  marginTop: 6,
};

const saveBtn: React.CSSProperties = {
  background: '#f97316',
  color: '#ffffff',
  border: 'none',
  borderRadius: 8,
  padding: '8px 14px',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  boxShadow: '0 1px 3px rgba(249,115,22,0.3)',
};

const statusText: React.CSSProperties = {
  color: '#9ca3af',
  fontSize: 12,
};
