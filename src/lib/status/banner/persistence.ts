/**
 * NEX Banner Studio — project persistence.
 *
 * Phase 3 lives in localStorage.
 *
 * Honest limits
 * ─────────────
 * - ~5 MB per origin typical quota. Projects with many embedded data-
 *   URL images can hit this ceiling; the save path returns an explicit
 *   error so the UI can surface it.
 * - No cross-device sync. No account-bound persistence. Cloud storage
 *   is gated on Batch 8 (owner directive).
 * - Object-URL image refs do NOT survive page reload. They are kept
 *   as-is so the editor can surface a "re-pick file" prompt when a
 *   project is reopened with missing session images.
 */

import type { BannerProject } from './project';

const INDEX_KEY  = 'nex.banner.projects';
const PROJECT_KEY = (id: string) => `nex.banner.project.${id}`;

export type ProjectIndexEntry = {
  id: string;
  name: string;
  updatedAt: string;
  createdAt: string;
};

export type SaveResult =
  | { ok: true }
  | { ok: false; code: 'quota_exceeded' | 'unavailable' | 'invalid'; message: string };

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.localStorage;
  } catch {
    return false;
  }
}

export function listProjects(): ProjectIndexEntry[] {
  if (!hasLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e): e is ProjectIndexEntry =>
        typeof e === 'object' && e !== null &&
        typeof e.id === 'string' &&
        typeof e.name === 'string'
      )
      .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  } catch {
    return [];
  }
}

export function loadProject(id: string): BannerProject | null {
  if (!hasLocalStorage()) return null;
  try {
    const raw = window.localStorage.getItem(PROJECT_KEY(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.schemaVersion === 1 && parsed.id === id) {
      return parsed as BannerProject;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveProject(project: BannerProject): SaveResult {
  if (!hasLocalStorage()) return { ok: false, code: 'unavailable', message: 'Local storage is not available.' };
  try {
    const payload = JSON.stringify(project);
    window.localStorage.setItem(PROJECT_KEY(project.id), payload);
    const index = listProjects().filter((e) => e.id !== project.id);
    index.unshift({ id: project.id, name: project.name, updatedAt: project.updatedAt, createdAt: project.createdAt });
    window.localStorage.setItem(INDEX_KEY, JSON.stringify(index));
    return { ok: true };
  } catch (err) {
    // Quota exceptions vary by browser; name === 'QuotaExceededError' is
    // the spec-ish signal.
    const name = (err as Error | undefined)?.name ?? '';
    if (/quota/i.test(name) || /quota/i.test(String(err))) {
      return {
        ok: false,
        code: 'quota_exceeded',
        message: 'Local storage is full. Remove embedded images or delete old projects.',
      };
    }
    return { ok: false, code: 'invalid', message: 'Could not save: ' + String(err) };
  }
}

export function deleteProject(id: string): void {
  if (!hasLocalStorage()) return;
  try {
    window.localStorage.removeItem(PROJECT_KEY(id));
    const index = listProjects().filter((e) => e.id !== id);
    window.localStorage.setItem(INDEX_KEY, JSON.stringify(index));
  } catch {
    /* swallow */
  }
}

export function duplicateProject(src: BannerProject): BannerProject {
  const now = new Date().toISOString();
  return {
    ...src,
    id: 'bp-' + Math.random().toString(36).slice(2, 10),
    name: src.name + ' (copy)',
    createdAt: now,
    updatedAt: now,
  };
}

/* ------------------------------------------------------------------ */
/* Object-URL rehydration check                                        */
/* ------------------------------------------------------------------ */

/**
 * Walk a project and return the set of layer ids whose source is an
 * object-URL (which won't survive reload). The UI uses this to prompt
 * the user to re-pick the file.
 */
export function layersNeedingRehydration(project: BannerProject): string[] {
  const out: string[] = [];
  const bg = project.master.background;
  // Background check surfaced separately in UI.
  if (bg.kind === 'image' && bg.src.kind === 'objectUrl') {
    out.push('__background__');
  }
  for (const l of project.master.layers) {
    if (l.kind === 'image' && l.src.kind === 'objectUrl') out.push(l.id);
  }
  return out;
}
