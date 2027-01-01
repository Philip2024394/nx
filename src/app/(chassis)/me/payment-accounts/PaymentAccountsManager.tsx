/**
 * PaymentAccountsManager — client component for the Payment Cards
 * workspace at /me/payment-accounts.
 *
 * Owner directive 2026-12-30. Lets a signed-in seller:
 *   • see all saved payment accounts (multi-currency, multi-country);
 *   • create a new account with an inline editor;
 *   • edit an existing account (patch);
 *   • remove an account (soft-delete — snapshots of already-sent chat
 *     cards are preserved, per sealed snapshot discipline).
 *
 * Deliberately minimal UI — follows the chrome used elsewhere under
 * /me/*. The card presentation (country flag + currency chrome) is
 * delivered in Workstream A.5 as a shared renderer so this editor and
 * the chat view agree pixel-for-pixel on how a card looks.
 */
'use client';

import { useCallback, useMemo, useState } from 'react';
import type { PaymentAccount } from '@/lib/types';

type FormState = {
  id: string | null;
  label: string;
  currency: string;
  countryIso: string;
  holderName: string;
  bankName: string;
  detailsJson: string;
  isDefaultForCurrency: boolean;
};

function emptyForm(): FormState {
  return {
    id: null,
    label: '',
    currency: 'GBP',
    countryIso: 'GB',
    holderName: '',
    bankName: '',
    detailsJson: '{\n  "sortCode": "",\n  "accountNumber": ""\n}',
    isDefaultForCurrency: false,
  };
}

function formFromAccount(a: PaymentAccount): FormState {
  return {
    id: a.id,
    label: a.label,
    currency: a.currency,
    countryIso: a.countryIso,
    holderName: a.holderName,
    bankName: a.bankName,
    detailsJson: JSON.stringify(a.accountDetails, null, 2),
    isDefaultForCurrency: a.isDefaultForCurrency,
  };
}

export default function PaymentAccountsManager({
  initialAccounts,
}: {
  initialAccounts: PaymentAccount[];
}) {
  const [accounts, setAccounts] = useState<PaymentAccount[]>(initialAccounts);
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sorted = useMemo(
    () => [...accounts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [accounts],
  );

  const onAdd = useCallback(() => {
    setError(null);
    setForm(emptyForm());
  }, []);

  const onEdit = useCallback((a: PaymentAccount) => {
    setError(null);
    setForm(formFromAccount(a));
  }, []);

  const onCancel = useCallback(() => {
    setError(null);
    setForm(null);
  }, []);

  const onSave = useCallback(async () => {
    if (!form) return;
    setError(null);
    let accountDetails: Record<string, string>;
    try {
      const raw = JSON.parse(form.detailsJson);
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new Error('details must be a JSON object');
      }
      accountDetails = {};
      for (const [k, v] of Object.entries(raw)) {
        if (typeof k !== 'string' || typeof v !== 'string') {
          throw new Error('details fields must be strings');
        }
        if (!k.length || !v.length) continue;
        accountDetails[k] = v;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'invalid details JSON');
      return;
    }

    const body = {
      label: form.label,
      currency: form.currency,
      countryIso: form.countryIso,
      holderName: form.holderName,
      bankName: form.bankName,
      accountDetails,
      isDefaultForCurrency: form.isDefaultForCurrency,
    };

    setBusy(true);
    try {
      const url = form.id
        ? `/api/me/payment-accounts/${encodeURIComponent(form.id)}`
        : '/api/me/payment-accounts';
      const method = form.id ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as {
        account?: PaymentAccount;
        error?: string;
      };
      if (!res.ok || !data.account) {
        setError(data.error ?? `save failed (${res.status})`);
        return;
      }
      setAccounts((prev) => {
        const without = prev.filter((p) => p.id !== data.account!.id);
        return [data.account!, ...without];
      });
      setForm(null);
    } finally {
      setBusy(false);
    }
  }, [form]);

  const onDelete = useCallback(async (id: string) => {
    if (!confirm('Remove this payment card? Already-sent snapshots stay intact.')) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(
        `/api/me/payment-accounts/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      );
      if (res.ok) {
        setAccounts((prev) => prev.filter((p) => p.id !== id));
      }
    } finally {
      setBusy(false);
    }
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {form === null && (
        <button
          type="button"
          onClick={onAdd}
          style={{
            padding: '8px 12px',
            borderRadius: 8,
            background: '#f97316',
            color: '#fff',
            border: '1px solid #ea580c',
            fontWeight: 600,
            alignSelf: 'flex-start',
          }}
        >
          + Add payment card
        </button>
      )}

      {form && (
        <PaymentAccountEditor
          form={form}
          busy={busy}
          error={error}
          onChange={setForm}
          onSave={onSave}
          onCancel={onCancel}
        />
      )}

      {sorted.length === 0 && form === null && (
        <p style={{ color: '#64748b', fontSize: 13 }}>
          You have no payment cards saved yet. Add one above.
        </p>
      )}

      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {sorted.map((a) => (
          <li
            key={a.id}
            style={{
              padding: 12,
              borderRadius: 10,
              background: '#0f172a',
              color: '#e2e8f0',
              border: '1px solid #1e293b',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>
                  {a.label}{' '}
                  <span style={{ color: '#f97316', fontSize: 12 }}>
                    {a.currency} · {a.countryIso}
                  </span>
                  {a.isDefaultForCurrency && (
                    <span
                      style={{
                        marginLeft: 6,
                        fontSize: 10,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: '#1e293b',
                        color: '#f97316',
                        border: '1px solid #f97316',
                      }}
                    >
                      default
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>
                  {a.bankName} — {a.holderName}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={() => onEdit(a)}
                  disabled={busy}
                  style={smallBtnStyle}
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(a.id)}
                  disabled={busy}
                  style={{ ...smallBtnStyle, borderColor: '#b91c1c', color: '#fecaca' }}
                >
                  Remove
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const smallBtnStyle: React.CSSProperties = {
  padding: '5px 10px',
  fontSize: 12,
  borderRadius: 6,
  background: '#1e293b',
  color: '#e2e8f0',
  border: '1px solid #334155',
  cursor: 'pointer',
};

function PaymentAccountEditor({
  form,
  busy,
  error,
  onChange,
  onSave,
  onCancel,
}: {
  form: FormState;
  busy: boolean;
  error: string | null;
  onChange: (f: FormState) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const patch = (partial: Partial<FormState>) => onChange({ ...form, ...partial });
  return (
    <div
      style={{
        padding: 12,
        borderRadius: 10,
        background: '#0f172a',
        color: '#e2e8f0',
        border: '1px solid #f97316',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <strong style={{ fontSize: 13 }}>
        {form.id ? 'Edit payment card' : 'New payment card'}
      </strong>
      <Field label="Label">
        <input
          value={form.label}
          onChange={(e) => patch({ label: e.target.value })}
          placeholder="e.g. Monzo GBP"
          style={inputStyle}
        />
      </Field>
      <div style={{ display: 'flex', gap: 8 }}>
        <Field label="Currency (ISO)">
          <input
            value={form.currency}
            onChange={(e) => patch({ currency: e.target.value.toUpperCase().slice(0, 3) })}
            placeholder="GBP"
            style={inputStyle}
          />
        </Field>
        <Field label="Country (ISO)">
          <input
            value={form.countryIso}
            onChange={(e) => patch({ countryIso: e.target.value.toUpperCase().slice(0, 2) })}
            placeholder="GB"
            style={inputStyle}
          />
        </Field>
      </div>
      <Field label="Account holder">
        <input
          value={form.holderName}
          onChange={(e) => patch({ holderName: e.target.value })}
          style={inputStyle}
        />
      </Field>
      <Field label="Bank name">
        <input
          value={form.bankName}
          onChange={(e) => patch({ bankName: e.target.value })}
          style={inputStyle}
        />
      </Field>
      <Field label="Account details (JSON object; keys and values are strings)">
        <textarea
          value={form.detailsJson}
          onChange={(e) => patch({ detailsJson: e.target.value })}
          rows={6}
          style={{ ...inputStyle, fontFamily: 'ui-monospace, monospace', whiteSpace: 'pre' }}
        />
      </Field>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
        <input
          type="checkbox"
          checked={form.isDefaultForCurrency}
          onChange={(e) => patch({ isDefaultForCurrency: e.target.checked })}
        />
        Use as default for {form.currency || 'this currency'}
      </label>
      {error && (
        <div
          style={{
            padding: '6px 8px',
            fontSize: 12,
            borderRadius: 6,
            background: 'rgba(239,68,68,0.15)',
            border: '1px solid rgba(239,68,68,0.5)',
            color: '#fecaca',
          }}
        >
          {error}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          onClick={onSave}
          disabled={busy}
          style={{
            padding: '7px 12px',
            borderRadius: 8,
            background: '#f97316',
            color: '#fff',
            border: '1px solid #ea580c',
            fontWeight: 600,
          }}
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          style={{ ...smallBtnStyle, padding: '7px 12px' }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: '#94a3b8' }}>
      {label}
      {children}
    </label>
  );
}

const inputStyle: React.CSSProperties = {
  padding: '7px 9px',
  borderRadius: 6,
  background: '#0b1221',
  color: '#e2e8f0',
  border: '1px solid #334155',
  fontSize: 13,
  width: '100%',
  boxSizing: 'border-box',
};
