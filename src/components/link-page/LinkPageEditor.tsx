'use client';

/**
 * LinkPageEditor — single-pane editor for the owner's Link Page.
 *
 * Three stacked sections:
 *   1. Profile — displayName, intro, description, location, theme.
 *   2. Links — list with inline edit, add-new row, reorder, enable toggle.
 *   3. Publish — current state, slug chip, publish/unpublish buttons.
 *
 * All mutations go through /api/link-page/*. The editor holds a working
 * copy and reconciles against the server response on each mutation —
 * the server is authoritative on `order` and timestamps.
 *
 * Reorder is deliberately a simple up/down button pair rather than
 * HTML5 drag/drop: it works identically on touch and desktop, is
 * accessible, and keeps the mobile-first chassis simple.
 */
import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { LinkEntry, LinkPage } from '@/lib/link-page/types';
import type { LinkPageTier } from '@/lib/link-page/themes';
import { LINK_PAGE_THEMES, isThemeAllowed } from '@/lib/link-page/themes';
import { LINK_CATEGORIES, getLinkCategoryDefinition } from '@/lib/link-page/categories';
import { validateLinkUrl } from '@/lib/link-page/validation';

interface Props {
  initialPage: LinkPage;
  ownerSlug: string | null;
  ownerTier: LinkPageTier;
}

type Status =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'error'; message: string }
  | { kind: 'saved' };

async function apiFetch(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers: {
      'content-type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  const parsed = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const err = typeof parsed === 'object' && parsed && 'error' in parsed
      ? String((parsed as { error: unknown }).error)
      : `http_${res.status}`;
    throw new Error(err);
  }
  return parsed;
}

export default function LinkPageEditor({ initialPage, ownerSlug, ownerTier }: Props) {
  const [page, setPage] = useState<LinkPage>(initialPage);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  function flashSaved() {
    setStatus({ kind: 'saved' });
    setTimeout(() => setStatus({ kind: 'idle' }), 1200);
  }

  async function run<T>(fn: () => Promise<T>): Promise<T | null> {
    setStatus({ kind: 'busy' });
    try {
      const value = await fn();
      flashSaved();
      return value;
    } catch (e) {
      setStatus({ kind: 'error', message: (e as Error).message });
      return null;
    }
  }

  async function patchHeader(patch: Partial<Record<string, unknown>>) {
    await run(async () => {
      const resp = await apiFetch('/api/link-page', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }) as { page: LinkPage };
      setPage(resp.page);
    });
  }

  async function addLink(input: { title: string; url: string; category: LinkEntry['category'] }) {
    return run(async () => {
      const resp = await apiFetch('/api/link-page/links', {
        method: 'POST',
        body: JSON.stringify(input),
      }) as { link: LinkEntry };
      setPage((prev) => ({ ...prev, links: [...prev.links, resp.link] }));
    });
  }

  async function patchLink(linkId: string, patch: Partial<LinkEntry>) {
    await run(async () => {
      const resp = await apiFetch(`/api/link-page/links/${encodeURIComponent(linkId)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }) as { link: LinkEntry };
      setPage((prev) => ({
        ...prev,
        links: prev.links.map((l) => (l.id === linkId ? resp.link : l)),
      }));
    });
  }

  async function removeLink(linkId: string) {
    await run(async () => {
      await apiFetch(`/api/link-page/links/${encodeURIComponent(linkId)}`, { method: 'DELETE' });
      setPage((prev) => ({
        ...prev,
        links: prev.links
          .filter((l) => l.id !== linkId)
          .map((l, i) => ({ ...l, order: i })),
      }));
    });
  }

  async function reorder(fromIdx: number, toIdx: number) {
    if (toIdx < 0 || toIdx >= page.links.length) return;
    const next = [...page.links];
    const [moved] = next.splice(fromIdx, 1);
    if (!moved) return;
    next.splice(toIdx, 0, moved);
    const nextIds = next.map((l) => l.id);
    setPage((prev) => ({ ...prev, links: next.map((l, i) => ({ ...l, order: i })) }));
    await run(async () => {
      await apiFetch('/api/link-page/links/reorder', {
        method: 'POST',
        body: JSON.stringify({ order: nextIds }),
      });
    });
  }

  async function doPublish() {
    if (!ownerSlug) {
      setStatus({ kind: 'error', message: 'Set your NEX username before publishing.' });
      return;
    }
    await run(async () => {
      const resp = await apiFetch('/api/link-page/publish', { method: 'POST' }) as { page: LinkPage };
      setPage(resp.page);
    });
  }

  async function doUnpublish() {
    await run(async () => {
      const resp = await apiFetch('/api/link-page/unpublish', { method: 'POST' }) as { page: LinkPage };
      setPage(resp.page);
    });
  }

  const publicUrl = ownerSlug ? `/link/${encodeURIComponent(ownerSlug)}` : null;

  return (
    <div data-testid="link-page-editor" className="min-h-full bg-white">
      <header className="sticky top-0 z-10 flex items-center gap-2 px-3 py-2 border-b border-ink-100 bg-white/95 backdrop-blur">
        <Link href="/me" className="text-xs text-brand-600 font-semibold" data-testid="link-page-back">← Back</Link>
        <div className="flex-1 min-w-0 flex items-center gap-2">
          <p className="text-sm font-bold truncate">Link Page</p>
          <span
            data-testid="link-page-status-pill"
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${page.published ? 'bg-emerald-100 text-emerald-700' : 'bg-ink-100 text-ink-600'}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${page.published ? 'bg-emerald-500' : 'bg-ink-400'}`} aria-hidden="true" />
            {page.published ? 'Live' : 'Draft'}
          </span>
        </div>
        {page.published && publicUrl && (
          <a
            href={publicUrl}
            target="_blank"
            rel="noreferrer"
            data-testid="link-page-view-live"
            className="px-2.5 py-1.5 rounded-md border border-brand-200 text-brand-700 text-xs font-semibold hover:bg-brand-50"
          >
            View
          </a>
        )}
        {page.published
          ? <button onClick={doUnpublish} className="px-3 py-1.5 rounded-md border border-ink-300 text-xs font-semibold hover:bg-ink-50" data-testid="link-page-unpublish">Unpublish</button>
          : <button onClick={doPublish} className="px-3 py-1.5 rounded-md bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 shadow-sm" data-testid="link-page-publish">Publish</button>}
      </header>

      <div className="px-3 pt-2">
        <StatusLine status={status} />
      </div>

      <section className="px-3 py-4 border-b border-ink-100">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-500 mb-2">Your public URL</h2>
        {publicUrl ? (
          page.published ? (
            <a
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
              data-testid="link-page-public-url"
              className="flex items-center justify-between gap-2 w-full px-3 py-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors"
            >
              <span className="flex-1 min-w-0 text-sm font-semibold truncate">
                nex.com{publicUrl}
              </span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 17L17 7M8 7h9v9" />
              </svg>
            </a>
          ) : (
            <div
              data-testid="link-page-public-url-draft"
              className="flex flex-col gap-1 w-full px-3 py-3 rounded-xl border border-dashed border-ink-200 bg-ink-50 text-ink-600"
            >
              <span className="text-xs font-semibold uppercase tracking-wider">Not published yet</span>
              <span className="text-sm">
                Press <span className="font-semibold text-ink-800">Publish</span> to make your page live at{' '}
                <span className="font-mono text-ink-800">nex.com{publicUrl}</span>.
              </span>
            </div>
          )
        ) : (
          <div className="px-3 py-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-sm">
            Set a NEX username in Account before publishing.
          </div>
        )}
      </section>

      <section className="px-3 py-4 border-b border-ink-100">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-500 mb-3">Profile</h2>
        <TextField label="Display name" value={page.displayName} onCommit={(v) => patchHeader({ displayName: v })} testId="link-page-display-name" />
        <TextField label="Intro (max 160 chars)" value={page.intro ?? ''} onCommit={(v) => patchHeader({ intro: v })} testId="link-page-intro" multiline />
        <TextField label="Description (max 800 chars)" value={page.description ?? ''} onCommit={(v) => patchHeader({ description: v })} testId="link-page-description" multiline />
        <TextField label="Location label (optional)" value={page.locationLabel ?? ''} onCommit={(v) => patchHeader({ locationLabel: v })} testId="link-page-location" />
      </section>

      <section className="px-3 py-4 border-b border-ink-100">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-500 mb-3">Theme</h2>
        <div className="grid grid-cols-2 gap-2" data-testid="link-page-theme-grid">
          {LINK_PAGE_THEMES.map((t) => {
            const locked = !isThemeAllowed(t.id, ownerTier);
            const selected = page.theme.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                disabled={locked}
                onClick={() => patchHeader({ themeId: t.id })}
                data-testid={`link-page-theme-${t.id}`}
                className={`text-left px-3 py-2 rounded-xl border text-xs font-semibold transition
                  ${selected ? 'border-brand-500 ring-2 ring-brand-500/40' : 'border-ink-200'}
                  ${locked ? 'opacity-50 cursor-not-allowed' : 'hover:border-brand-300'}`}
              >
                <span className="block">{t.label}</span>
                <span className="block text-[10px] font-normal text-ink-500 mt-0.5">
                  {locked ? `Requires ${t.tierRequired}` : t.description}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="px-3 py-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-500 mb-3">
          Links ({page.links.length})
        </h2>
        <ul className="flex flex-col gap-2 mb-3" role="list" data-testid="link-page-link-list">
          {page.links.map((link, idx) => (
            <li key={link.id}>
              <LinkRow
                link={link}
                onPatch={(p) => patchLink(link.id, p)}
                onDelete={() => removeLink(link.id)}
                onMoveUp={() => reorder(idx, idx - 1)}
                onMoveDown={() => reorder(idx, idx + 1)}
                canMoveUp={idx > 0}
                canMoveDown={idx < page.links.length - 1}
              />
            </li>
          ))}
        </ul>
        <AddLinkRow onAdd={addLink} />
      </section>
    </div>
  );
}

function StatusLine({ status }: { status: Status }) {
  if (status.kind === 'idle')  return <p className="text-[10px] text-ink-400">All changes saved</p>;
  if (status.kind === 'busy')  return <p className="text-[10px] text-ink-500">Saving…</p>;
  if (status.kind === 'saved') return <p className="text-[10px] text-emerald-600">Saved</p>;
  return <p className="text-[10px] text-rose-600" data-testid="link-page-error">Error: {status.message}</p>;
}

function TextField({
  label,
  value,
  onCommit,
  multiline,
  testId,
}: {
  label: string;
  value: string;
  onCommit: (v: string) => void;
  multiline?: boolean;
  testId?: string;
}) {
  const [local, setLocal] = useState(value);
  return (
    <label className="block mb-3">
      <span className="block text-[11px] font-semibold text-ink-600 mb-1">{label}</span>
      {multiline ? (
        <textarea
          value={local}
          onChange={(e) => setLocal(e.target.value)}
          onBlur={() => local !== value && onCommit(local)}
          data-testid={testId}
          rows={2}
          className="w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm focus:border-brand-400 focus:outline-none"
        />
      ) : (
        <input
          type="text"
          value={local}
          onChange={(e) => setLocal(e.target.value)}
          onBlur={() => local !== value && onCommit(local)}
          data-testid={testId}
          className="w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm focus:border-brand-400 focus:outline-none"
        />
      )}
    </label>
  );
}

function LinkRow({
  link, onPatch, onDelete, onMoveUp, onMoveDown, canMoveUp, canMoveDown,
}: {
  link: LinkEntry;
  onPatch: (patch: Partial<LinkEntry>) => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
}) {
  const [title, setTitle] = useState(link.title);
  const [url, setUrl] = useState(link.url);
  const [category, setCategory] = useState<LinkEntry['category']>(link.category);
  const [open, setOpen] = useState(false);
  const categoryLabel = useMemo(() => getLinkCategoryDefinition(link.category).label, [link.category]);

  return (
    <div
      data-testid={`link-page-link-${link.id}`}
      className={`border rounded-xl px-3 py-2 ${link.enabled ? 'border-ink-200 bg-white' : 'border-ink-100 bg-ink-50 opacity-70'}`}
    >
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate">{link.title}</p>
          <p className="text-[10px] text-ink-500 truncate">{categoryLabel} · {link.url}</p>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Move up"   disabled={!canMoveUp}   onClick={onMoveUp}   className="p-1 text-ink-500 disabled:opacity-30" data-testid={`link-page-move-up-${link.id}`}>↑</button>
          <button type="button" aria-label="Move down" disabled={!canMoveDown} onClick={onMoveDown} className="p-1 text-ink-500 disabled:opacity-30" data-testid={`link-page-move-down-${link.id}`}>↓</button>
          <button type="button" onClick={() => setOpen((v) => !v)} className="text-[11px] font-semibold text-brand-600" data-testid={`link-page-edit-${link.id}`}>
            {open ? 'Done' : 'Edit'}
          </button>
        </div>
      </div>
      {open && (
        <div className="mt-2 pt-2 border-t border-ink-100">
          <label className="block mb-2">
            <span className="block text-[10px] font-semibold text-ink-500 mb-1">Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => title !== link.title && onPatch({ title })} className="w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm" data-testid={`link-page-edit-title-${link.id}`} />
          </label>
          <label className="block mb-2">
            <span className="block text-[10px] font-semibold text-ink-500 mb-1">URL</span>
            <input value={url} onChange={(e) => setUrl(e.target.value)} onBlur={() => url !== link.url && onPatch({ url })} className="w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm" data-testid={`link-page-edit-url-${link.id}`} />
          </label>
          <label className="block mb-2">
            <span className="block text-[10px] font-semibold text-ink-500 mb-1">Category</span>
            <select
              value={category}
              onChange={(e) => {
                const v = e.target.value as LinkEntry['category'];
                setCategory(v);
                onPatch({ category: v });
              }}
              data-testid={`link-page-edit-category-${link.id}`}
              className="w-full rounded-md border border-ink-200 px-2 py-1.5 text-sm bg-white"
            >
              {LINK_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 text-xs">
              <input type="checkbox" checked={link.enabled} onChange={(e) => onPatch({ enabled: e.target.checked })} data-testid={`link-page-toggle-${link.id}`} />
              <span>Visible on public page</span>
            </label>
            <button type="button" onClick={onDelete} className="text-[11px] font-semibold text-rose-600" data-testid={`link-page-delete-${link.id}`}>Delete</button>
          </div>
        </div>
      )}
    </div>
  );
}

function AddLinkRow({
  onAdd,
}: {
  onAdd: (input: { title: string; url: string; category: LinkEntry['category'] }) => Promise<unknown>;
}) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState<LinkEntry['category']>('website');
  const [working, setWorking] = useState(false);
  const [touchedUrl, setTouchedUrl] = useState(false);

  const trimmedUrl = url.trim();
  const trimmedTitle = title.trim();
  const urlError = trimmedUrl.length === 0
    ? null
    : (validateLinkUrl(trimmedUrl) ? null : 'Enter a valid https:// URL');
  const canSubmit = trimmedTitle.length > 0 && trimmedUrl.length > 0 && urlError === null && !working;
  const showUrlError = touchedUrl && urlError !== null;

  return (
    <div className="border-2 border-dashed border-ink-200 rounded-xl px-3 py-3 bg-ink-50/40" data-testid="link-page-add-row">
      <p className="text-[11px] font-bold text-ink-600 uppercase tracking-wider mb-2">Add a link</p>
      <label className="block mb-2">
        <span className="sr-only">Title</span>
        <input
          placeholder="e.g. My online shop"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          data-testid="link-page-add-title"
          className="w-full rounded-md border border-ink-200 px-2.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-400"
        />
      </label>
      <label className="block mb-2">
        <span className="sr-only">URL</span>
        <input
          type="url"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={getLinkCategoryDefinition(category).urlPlaceholder}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onBlur={() => setTouchedUrl(true)}
          data-testid="link-page-add-url"
          aria-invalid={showUrlError}
          aria-describedby={showUrlError ? 'link-page-add-url-error' : undefined}
          className={`w-full rounded-md border px-2.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 ${showUrlError ? 'border-red-400 focus:ring-red-500/40' : 'border-ink-200 focus:ring-brand-500/40 focus:border-brand-400'}`}
        />
        {showUrlError && (
          <p id="link-page-add-url-error" className="mt-1 text-[11px] font-medium text-red-600" data-testid="link-page-add-url-error">
            {urlError}
          </p>
        )}
      </label>
      <div className="flex items-center gap-2">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as LinkEntry['category'])}
          data-testid="link-page-add-category"
          className="flex-1 rounded-md border border-ink-200 px-2 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/40"
        >
          {LINK_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <button
          type="button"
          disabled={!canSubmit}
          data-testid="link-page-add-submit"
          onClick={async () => {
            setWorking(true);
            await onAdd({ title: trimmedTitle, url: trimmedUrl, category });
            setWorking(false);
            setTitle('');
            setUrl('');
            setTouchedUrl(false);
          }}
          className="px-3.5 py-2 rounded-md bg-brand-600 text-white text-xs font-semibold shadow-sm disabled:opacity-50 disabled:shadow-none hover:bg-brand-700 transition-colors"
        >
          {working ? 'Adding…' : 'Add'}
        </button>
      </div>
    </div>
  );
}
