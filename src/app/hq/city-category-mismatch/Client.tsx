'use client';

/**
 * Client-side triage table for /hq/city-category-mismatch.
 *
 * Renders the filtered review rows and exposes three actions:
 *   • Approve — mark the row `approved` (legitimate outside-category
 *     listing). Stamps `reviewedBy` + `reviewedAt` server-side.
 *   • Flag    — mark the row `flagged` (misuse). Also stamps reviewer
 *     metadata. Does NOT unpublish the product — downstream discovery
 *     decides what to do with flagged rows.
 *   • Note    — optional free-text reviewer note (<=1000 chars), sent
 *     alongside the status PATCH.
 *
 * Doctrine:
 *   • We do NOT let HQ set status back to `pending` via this UI. The
 *     server-side PATCH endpoint only accepts `approved` or `flagged`.
 *   • We do NOT render a "re-open" button — that would invite the
 *     pattern of bouncing rows between states and muddy the forensic
 *     trail. If a decision needs reversing, flip to the opposite
 *     status with a note explaining why.
 *
 * All network activity goes through the existing PATCH endpoint at
 * `/api/nex-city/category-mismatch-reviews/[id]`, which runs its own
 * HQ auth gate. This client sends credentials by default.
 */
import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { CityCategoryMismatchReview } from '@/lib/nex-city/types';
import type { ReviewStatus } from '@/lib/nex-city/category-mismatch-queue';

export interface EnrichedReviewRow {
  row: CityCategoryMismatchReview;
  merchantDisplayName: string;
  merchantNexId: string | null;
  productName: string;
  productPublished: boolean;
  merchantCategoryLabel: string | null;
  productDepartmentLabel: string | null;
  productCategoryLabel: string | null;
}

interface Props {
  rows: EnrichedReviewRow[];
  statusFilter: ReviewStatus | null;
  businessFilter: string | null;
  /** Viewer's HQ user id — shown inline after their own triage so the
   *  reviewer can see what they just did without refreshing the page. */
  reviewerId: string;
}

export default function CategoryMismatchQueueClient({
  rows,
  statusFilter,
  businessFilter,
}: Props) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorById, setErrorById] = useState<Record<string, string>>({});
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();

  const visibleRows = useMemo(() => rows, [rows]);

  const triage = async (id: string, status: 'approved' | 'flagged') => {
    setBusyId(id);
    setErrorById((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    try {
      const note = (noteById[id] ?? '').trim();
      const res = await fetch(
        `/api/nex-city/category-mismatch-reviews/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(
            note.length > 0 ? { status, note } : { status },
          ),
        },
      );
      if (!res.ok) {
        const reason =
          res.status === 404
            ? 'not_found'
            : res.status === 422
              ? 'bad_status'
              : `http_${res.status}`;
        setErrorById((prev) => ({ ...prev, [id]: reason }));
        return;
      }
      // Clear any stashed note for that row and refresh server data so
      // the counts panel + filtered table reflect the new status.
      setNoteById((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      startTransition(() => router.refresh());
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [id]: err instanceof Error ? err.message : 'network_error',
      }));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <FilterBar
        statusFilter={statusFilter}
        businessFilter={businessFilter}
      />

      {visibleRows.length === 0 ? (
        <EmptyState statusFilter={statusFilter} businessFilter={businessFilter} />
      ) : (
        <div
          style={{
            overflowX: 'auto',
            background: '#fff',
            border: '1px solid #e2e8f0',
            borderRadius: 8,
          }}
        >
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: 13,
            }}
          >
            <thead>
              <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                <th style={th}>When</th>
                <th style={th}>Merchant</th>
                <th style={th}>Product</th>
                <th style={th}>Declared business category</th>
                <th style={th}>Product classification</th>
                <th style={th}>Level</th>
                <th style={th}>History</th>
                <th style={th}>Status</th>
                <th style={th}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((r) => {
                const busy = busyId === r.row.id || isPending;
                const err = errorById[r.row.id];
                return (
                  <tr
                    key={r.row.id}
                    style={{ borderTop: '1px solid #e2e8f0', verticalAlign: 'top' }}
                  >
                    <td style={td}>
                      <time dateTime={r.row.createdAt}>
                        {formatInstant(r.row.createdAt)}
                      </time>
                    </td>
                    <td style={td}>
                      <div>{r.merchantDisplayName}</div>
                      {r.merchantNexId != null && (
                        <div style={muted}>{r.merchantNexId}</div>
                      )}
                      <div style={muted}>
                        <button
                          type="button"
                          onClick={() =>
                            router.push(
                              `/hq/city-category-mismatch?business=${encodeURIComponent(
                                r.row.businessId,
                              )}`,
                            )
                          }
                          style={linkButton}
                        >
                          filter to this merchant
                        </button>
                      </div>
                    </td>
                    <td style={td}>
                      <div>{r.productName}</div>
                      <div style={muted}>
                        {r.productPublished ? 'published' : 'unpublished'}
                      </div>
                    </td>
                    <td style={td}>
                      {r.merchantCategoryLabel ?? (
                        <span style={muted}>(none set)</span>
                      )}
                    </td>
                    <td style={td}>
                      <div>{r.productDepartmentLabel ?? '—'}</div>
                      {r.productCategoryLabel &&
                        r.productCategoryLabel !== r.productDepartmentLabel && (
                          <div style={muted}>{r.productCategoryLabel}</div>
                        )}
                    </td>
                    <td style={td}>
                      <LevelBadge level={r.row.level} />
                    </td>
                    <td style={td}>
                      <div>{r.row.priorCountForBusiness} prior</div>
                    </td>
                    <td style={td}>
                      <StatusBadge status={r.row.status} />
                      {r.row.status !== 'pending' && r.row.reviewedAt && (
                        <div style={muted}>
                          {formatInstant(r.row.reviewedAt)}
                        </div>
                      )}
                      {r.row.reviewerNote && (
                        <div style={{ ...muted, whiteSpace: 'pre-wrap' }}>
                          “{r.row.reviewerNote}”
                        </div>
                      )}
                    </td>
                    <td style={td}>
                      {r.row.status === 'pending' ? (
                        <>
                          <textarea
                            placeholder="Optional reviewer note"
                            value={noteById[r.row.id] ?? ''}
                            onChange={(e) =>
                              setNoteById((prev) => ({
                                ...prev,
                                [r.row.id]: e.target.value,
                              }))
                            }
                            rows={2}
                            maxLength={1000}
                            disabled={busy}
                            style={{
                              width: '100%',
                              minWidth: 180,
                              fontSize: 12,
                              padding: 6,
                              border: '1px solid #cbd5e1',
                              borderRadius: 4,
                              marginBottom: 6,
                              boxSizing: 'border-box',
                            }}
                          />
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              onClick={() => triage(r.row.id, 'approved')}
                              disabled={busy}
                              style={btnApprove}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => triage(r.row.id, 'flagged')}
                              disabled={busy}
                              style={btnFlag}
                            >
                              Flag
                            </button>
                          </div>
                          {err && (
                            <div style={errorText} role="alert">
                              {err}
                            </div>
                          )}
                        </>
                      ) : (
                        <span style={muted}>resolved</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function FilterBar({
  statusFilter,
  businessFilter,
}: {
  statusFilter: ReviewStatus | null;
  businessFilter: string | null;
}) {
  const router = useRouter();
  const currentHref = (next: { status?: ReviewStatus | null; business?: string | null }) => {
    const params = new URLSearchParams();
    const status = next.status !== undefined ? next.status : statusFilter;
    const business =
      next.business !== undefined ? next.business : businessFilter;
    if (status) params.set('status', status);
    if (business) params.set('business', business);
    const q = params.toString();
    return q ? `/hq/city-category-mismatch?${q}` : '/hq/city-category-mismatch';
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        marginBottom: 12,
        flexWrap: 'wrap',
      }}
    >
      <span style={{ fontSize: 12, color: '#64748b', marginRight: 4 }}>
        Filter:
      </span>
      <TabLink
        active={statusFilter === null && businessFilter === null}
        onClick={() =>
          router.push(currentHref({ status: null, business: null }))
        }
      >
        All
      </TabLink>
      <TabLink
        active={statusFilter === 'pending'}
        onClick={() => router.push(currentHref({ status: 'pending' }))}
      >
        Pending
      </TabLink>
      <TabLink
        active={statusFilter === 'approved'}
        onClick={() => router.push(currentHref({ status: 'approved' }))}
      >
        Approved
      </TabLink>
      <TabLink
        active={statusFilter === 'flagged'}
        onClick={() => router.push(currentHref({ status: 'flagged' }))}
      >
        Flagged
      </TabLink>
      {businessFilter && (
        <>
          <span style={{ fontSize: 12, color: '#64748b', marginLeft: 12 }}>
            Business: <code>{businessFilter}</code>
          </span>
          <button
            type="button"
            onClick={() => router.push(currentHref({ business: null }))}
            style={linkButton}
          >
            clear
          </button>
        </>
      )}
    </div>
  );
}

function EmptyState({
  statusFilter,
  businessFilter,
}: {
  statusFilter: ReviewStatus | null;
  businessFilter: string | null;
}) {
  let message = 'No category mismatch reviews recorded yet.';
  if (statusFilter === 'pending') {
    message = 'No pending reviews. HQ is caught up.';
  } else if (statusFilter === 'approved') {
    message = 'No approved rows.';
  } else if (statusFilter === 'flagged') {
    message = 'No flagged rows.';
  }
  if (businessFilter) {
    message += ' (for this merchant filter)';
  }
  return (
    <div
      style={{
        background: '#fff',
        border: '1px dashed #e2e8f0',
        borderRadius: 8,
        padding: 24,
        textAlign: 'center',
        color: '#64748b',
        fontSize: 13,
      }}
    >
      {message}
    </div>
  );
}

function LevelBadge({ level }: { level: 'warn' | 'review' }) {
  const bg = level === 'review' ? '#fee2e2' : '#fef3c7';
  const fg = level === 'review' ? '#991b1b' : '#92400e';
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: 4,
        background: bg,
        color: fg,
        fontSize: 11,
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
      }}
    >
      {level}
    </span>
  );
}

function StatusBadge({ status }: { status: 'pending' | 'approved' | 'flagged' }) {
  const palette =
    status === 'approved'
      ? { bg: '#dcfce7', fg: '#166534' }
      : status === 'flagged'
        ? { bg: '#fee2e2', fg: '#991b1b' }
        : { bg: '#fef3c7', fg: '#92400e' };
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: 4,
        background: palette.bg,
        color: palette.fg,
        fontSize: 11,
        fontWeight: 600,
      }}
    >
      {status}
    </span>
  );
}

function TabLink({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        padding: '4px 10px',
        borderRadius: 4,
        border: '1px solid',
        borderColor: active ? '#0f172a' : '#cbd5e1',
        background: active ? '#0f172a' : '#fff',
        color: active ? '#fff' : '#334155',
        fontSize: 12,
        fontWeight: 500,
        cursor: 'pointer',
      }}
    >
      {children}
    </button>
  );
}

function formatInstant(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, 'Z');
  } catch {
    return iso;
  }
}

const th: React.CSSProperties = {
  padding: '8px 12px',
  fontWeight: 600,
  color: '#475569',
  borderBottom: '1px solid #e2e8f0',
};
const td: React.CSSProperties = {
  padding: '8px 12px',
  color: '#0f172a',
};
const muted: React.CSSProperties = {
  color: '#64748b',
  fontSize: 11,
};
const linkButton: React.CSSProperties = {
  background: 'transparent',
  border: 'none',
  padding: 0,
  color: '#2563eb',
  cursor: 'pointer',
  fontSize: 11,
  textDecoration: 'underline',
};
const btnApprove: React.CSSProperties = {
  padding: '4px 10px',
  background: '#166534',
  color: '#fff',
  border: 'none',
  borderRadius: 4,
  fontSize: 12,
  cursor: 'pointer',
};
const btnFlag: React.CSSProperties = {
  padding: '4px 10px',
  background: '#991b1b',
  color: '#fff',
  border: 'none',
  borderRadius: 4,
  fontSize: 12,
  cursor: 'pointer',
};
const errorText: React.CSSProperties = {
  marginTop: 6,
  color: '#991b1b',
  fontSize: 11,
};
