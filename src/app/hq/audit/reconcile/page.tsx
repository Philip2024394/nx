/**
 * HQ send-as reconciliation surface (owner-sealed 2026-12-28, Workstream B).
 *
 * Read-only operator UI: paste an operation_id, see the three-outcome
 * classification plus the raw ledger / audit / message rows. Never
 * mutates. If an operator needs to "retry" they do so through the
 * normal send-as path with a NEW operation_id.
 *
 * Authorisation is enforced by both the layout (requireAdminForPage)
 * AND the underlying API route (requireHqPermission hq:audit:reconcile),
 * so fetching a report from the browser without a session fails with
 * a 403 from the API.
 */
'use client';

import { useState, type FormEvent } from 'react';

interface ReconcileReport {
  operationId: string;
  outcome: 'confirmed_success' | 'confirmed_failure' | 'uncertain';
  ledger: {
    present: boolean;
    state: 'pending' | 'succeeded' | 'failed' | null;
    startedAt: string | null;
    completedAt: string | null;
    failedAt: string | null;
    failureReason: string | null;
    messageId: string | null;
    actorNexId: string | null;
    conversationId: string | null;
    accountUserId: string | null;
  };
  audit: {
    requestedPresent: boolean;
    completedPresent: boolean;
    failedPresent: boolean;
    eventIds: string[];
  };
  message: {
    present: boolean | null;
    createdAt: string | null;
  };
  reasoning: string;
}

const OUTCOME_COLOR: Record<ReconcileReport['outcome'], string> = {
  confirmed_success: '#10b981',
  confirmed_failure: '#ef4444',
  uncertain: '#f59e0b',
};

export default function HqReconcilePage() {
  const [operationId, setOperationId] = useState('');
  const [report, setReport] = useState<ReconcileReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setReport(null);
    setError(null);
    const trimmed = operationId.trim();
    if (trimmed.length < 8) {
      setError('operation_id_malformed');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/hq/audit/reconcile/${encodeURIComponent(trimmed)}`,
        { credentials: 'same-origin' },
      );
      const body = await res.json();
      if (!res.ok) {
        setError(typeof body?.error === 'string' ? body.error : `http_${res.status}`);
        return;
      }
      setReport(body as ReconcileReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'network_error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, marginBottom: 4 }}>Send-as reconciliation</h1>
      <p style={{ color: '#9ca3af', marginBottom: 16, fontSize: 13 }}>
        Read-only lookup for a single HQ send-as operation_id. Distinguishes
        confirmed success, confirmed failure, and uncertain outcomes. Never
        mutates — retries happen through the normal send-as path with a NEW
        operation_id.
      </p>

      <form onSubmit={onSubmit} style={{ display: 'flex', gap: 8, marginBottom: 24 }}>
        <input
          type="text"
          placeholder="op_XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX"
          value={operationId}
          onChange={(e) => setOperationId(e.target.value)}
          style={inputStyle}
          autoComplete="off"
          spellCheck={false}
          aria-label="operation id"
        />
        <button type="submit" disabled={loading} style={buttonStyle}>
          {loading ? 'Looking up…' : 'Look up'}
        </button>
      </form>

      {error && (
        <div style={errorStyle} role="alert">
          <strong>Error:</strong> {error}
        </div>
      )}

      {report && (
        <div>
          <div
            style={{
              ...outcomeStyle,
              borderColor: OUTCOME_COLOR[report.outcome],
              color: OUTCOME_COLOR[report.outcome],
            }}
          >
            {report.outcome.replace('_', ' ').toUpperCase()}
          </div>
          <p style={{ fontSize: 13, marginBottom: 20 }}>{report.reasoning}</p>

          <h2 style={h2Style}>Ledger</h2>
          <table style={tableStyle}>
            <tbody>
              <Row k="present" v={String(report.ledger.present)} />
              <Row k="state" v={report.ledger.state ?? '—'} />
              <Row k="started_at" v={report.ledger.startedAt ?? '—'} />
              <Row k="completed_at" v={report.ledger.completedAt ?? '—'} />
              <Row k="failed_at" v={report.ledger.failedAt ?? '—'} />
              <Row k="failure_reason" v={report.ledger.failureReason ?? '—'} />
              <Row k="message_id" v={report.ledger.messageId ?? '—'} mono />
              <Row k="actor_nex_id" v={report.ledger.actorNexId ?? '—'} mono />
              <Row k="conversation_id" v={report.ledger.conversationId ?? '—'} mono />
              <Row k="account_user_id" v={report.ledger.accountUserId ?? '—'} mono />
            </tbody>
          </table>

          <h2 style={h2Style}>Audit</h2>
          <table style={tableStyle}>
            <tbody>
              <Row k="requested audit" v={String(report.audit.requestedPresent)} />
              <Row k="completed audit" v={String(report.audit.completedPresent)} />
              <Row k="failed audit" v={String(report.audit.failedPresent)} />
              <Row k="event ids" v={report.audit.eventIds.join(', ') || '—'} mono />
            </tbody>
          </table>

          <h2 style={h2Style}>Message</h2>
          <table style={tableStyle}>
            <tbody>
              <Row k="present" v={report.message.present === null ? 'n/a' : String(report.message.present)} />
              <Row k="created_at" v={report.message.createdAt ?? '—'} />
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Row({ k, v, mono = false }: { k: string; v: string; mono?: boolean }) {
  return (
    <tr>
      <td style={{ ...tdStyle, color: '#9ca3af', width: 180 }}>{k}</td>
      <td style={{ ...tdStyle, fontFamily: mono ? 'monospace' : undefined, fontSize: mono ? 12 : 13 }}>{v}</td>
    </tr>
  );
}

const inputStyle: React.CSSProperties = {
  flex: 1,
  padding: '8px 12px',
  background: '#111',
  border: '1px solid #333',
  borderRadius: 6,
  color: '#eee',
  fontFamily: 'monospace',
  fontSize: 13,
};
const buttonStyle: React.CSSProperties = {
  padding: '8px 16px',
  background: '#1f2937',
  border: '1px solid #374151',
  borderRadius: 6,
  color: '#eee',
  cursor: 'pointer',
  fontSize: 13,
};
const outcomeStyle: React.CSSProperties = {
  display: 'inline-block',
  padding: '6px 12px',
  border: '2px solid',
  borderRadius: 4,
  fontWeight: 700,
  marginBottom: 12,
  letterSpacing: 1,
};
const errorStyle: React.CSSProperties = {
  padding: 12,
  background: '#2a0e0e',
  border: '1px solid #7f1d1d',
  borderRadius: 6,
  color: '#fca5a5',
  fontSize: 13,
  marginBottom: 16,
};
const h2Style: React.CSSProperties = { fontSize: 16, marginTop: 24, marginBottom: 8 };
const tableStyle: React.CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: 13,
};
const tdStyle: React.CSSProperties = {
  padding: '6px 8px',
  borderBottom: '1px solid #1f2937',
  verticalAlign: 'top',
};
