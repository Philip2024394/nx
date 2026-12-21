'use client';

/**
 * NEX Banner Studio — projects modal.
 *
 * Save / open / duplicate / delete on localStorage-persisted projects.
 * Honest about limits: object-URL images do not survive reload until
 * cloud storage is authorised.
 */

import React, { useEffect, useState } from 'react';
import type { BannerProject } from '@/lib/status/banner/project';
import {
  deleteProject,
  duplicateProject,
  layersNeedingRehydration,
  listProjects,
  loadProject,
  saveProject,
  type ProjectIndexEntry,
  type SaveResult,
} from '@/lib/status/banner/persistence';

type Props = {
  current: BannerProject;
  onClose: () => void;
  onLoad: (p: BannerProject) => void;
};

export default function BannerProjectsModal({ current, onClose, onLoad }: Props) {
  const [entries, setEntries] = useState<ProjectIndexEntry[]>([]);
  const [saveMsg, setSaveMsg] = useState<SaveResult | null>(null);

  useEffect(() => {
    setEntries(listProjects());
  }, []);

  const refresh = () => setEntries(listProjects());

  const handleSave = () => {
    const r = saveProject(current);
    setSaveMsg(r);
    refresh();
  };

  const handleOpen = (id: string) => {
    const p = loadProject(id);
    if (!p) return;
    const missing = layersNeedingRehydration(p);
    if (missing.length > 0) {
      // eslint-disable-next-line no-alert
      alert(
        'Some images in this project were session-only object URLs and did not persist across reload. You will need to re-pick those files.'
      );
    }
    onLoad(p);
    onClose();
  };

  const handleDuplicate = (id: string) => {
    const src = loadProject(id);
    if (!src) return;
    const dup = duplicateProject(src);
    saveProject(dup);
    refresh();
  };

  const handleDelete = (id: string) => {
    // eslint-disable-next-line no-alert
    if (!confirm('Delete this project? This cannot be undone.')) return;
    deleteProject(id);
    refresh();
  };

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
      <div className="bg-neutral-900 border border-white/10 rounded-2xl w-full max-w-2xl max-h-[80vh] overflow-hidden flex flex-col text-white">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="font-semibold">Your projects</div>
          <button type="button" onClick={onClose} className="text-white/60 hover:text-white">✕</button>
        </div>

        <div className="px-4 py-3 border-b border-white/10 flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={handleSave}
            className="px-3 py-1.5 rounded bg-brand-500 hover:bg-brand-400 text-white font-semibold"
          >Save current</button>
          <div className="text-white/60">Project: <span className="text-white">{current.name}</span></div>
          {saveMsg?.ok && <div className="text-emerald-400 ml-auto">Saved ✓</div>}
          {saveMsg && !saveMsg.ok && <div className="text-red-400 ml-auto">{saveMsg.message}</div>}
        </div>

        <div className="flex-1 overflow-y-auto">
          {entries.length === 0 && (
            <div className="px-4 py-6 text-center text-sm text-white/60">
              You haven&apos;t saved any projects yet. Click Save current to begin.
            </div>
          )}
          <ul className="divide-y divide-white/5">
            {entries.map((e) => (
              <li key={e.id} className="px-4 py-3 flex items-center gap-3 text-sm">
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{e.name}</div>
                  <div className="text-xs text-white/50">Updated {formatDate(e.updatedAt)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpen(e.id)}
                  className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-xs"
                >Open</button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(e.id)}
                  className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-xs"
                >Duplicate</button>
                <button
                  type="button"
                  onClick={() => handleDelete(e.id)}
                  className="px-2 py-1 rounded bg-red-500/80 hover:bg-red-500 text-xs text-white"
                >Delete</button>
              </li>
            ))}
          </ul>
        </div>

        <div className="px-4 py-2 border-t border-white/10 text-[11px] text-white/40">
          Storage: this browser only. Projects live in localStorage (~5 MB cap). Cloud sync is a separate workstream.
        </div>
      </div>
    </div>
  );
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return iso;
  }
}
