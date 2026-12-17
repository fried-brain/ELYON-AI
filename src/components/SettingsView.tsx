import React, { useState } from 'react';
import { api } from '../api';
import type { SystemSnapshot } from '../core/types';
import { Download, RotateCcw, Save, ShieldCheck, Upload } from 'lucide-react';

interface SettingsViewProps {
  snapshot: SystemSnapshot;
  onDataChanged: () => void;
}

export function SettingsView({ snapshot, onDataChanged }: SettingsViewProps) {
  const [creatorNotes, setCreatorNotes] = useState(snapshot.creator.notes);
  const [objectivesText, setObjectivesText] = useState(snapshot.creator.assignedObjectives.join('\n'));
  const [sandboxTimeoutMs, setSandboxTimeoutMs] = useState(snapshot.securityPolicy.sandboxTimeoutMs);
  const [maxAgentsPerTask, setMaxAgentsPerTask] = useState(snapshot.securityPolicy.maxAgentsPerTask);
  const [requireSkillApproval, setRequireSkillApproval] = useState(
    snapshot.securityPolicy.requireCreatorApprovalForSkills
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSaveCreator = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await api.updateCreator({
        notes: creatorNotes,
        assignedObjectives: objectivesText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
      });
      setNotice('Creator Aman Verma profile and assigned objectives saved to SQLite.');
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSaveSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await api.updateSecurity({
        sandboxTimeoutMs,
        maxAgentsPerTask,
        requireCreatorApprovalForSkills: requireSkillApproval,
      });
      setNotice('Security policy parameters updated within immutable safety invariants.');
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDownloadBackup = async () => {
    setError(null);
    try {
      const data = await api.exportBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `elyon-memory-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice('Downloaded full ELYON SQLite JSON memory backup.');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Record<string, unknown>;
        const res = await api.restoreBackup(parsed);
        setNotice(`Restored ${res.restoredKnowledge} knowledge records and ${res.restoredVocab} vocabulary entries.`);
        onDataChanged();
      } catch (err) {
        setError((err as Error).message);
      }
    };
    reader.readAsText(file);
  };

  const handleReset = async () => {
    setError(null);
    try {
      await api.resetToBirth();
      setConfirmReset(false);
      setNotice('ELYON has been cleanly re-initialized to Stage 0 — Birth (only ELYON & Aman Verma identity facts remain).');
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      {(notice || error) && (
        <div
          className={`p-3 rounded-md border text-xs ${
            error
              ? 'border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300'
              : 'border-sky-200 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/25 text-sky-900 dark:text-sky-200'
          }`}
        >
          {error ?? notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Creator Profile */}
        <form
          onSubmit={handleSaveCreator}
          className="lg:col-span-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Creator Profile — {snapshot.creator.name}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Explicitly stored creator context and assigned learning objectives. ELYON keeps creator instructions distinct from verified empirical facts.
            </p>
          </div>

          <div>
            <label htmlFor="creator-notes" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
              Creator Context & Notes
            </label>
            <textarea
              id="creator-notes"
              rows={3}
              value={creatorNotes}
              onChange={(e) => setCreatorNotes(e.target.value)}
              className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md p-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="creator-objectives" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
              Assigned Learning Objectives (one per line)
            </label>
            <textarea
              id="creator-objectives"
              rows={3}
              value={objectivesText}
              onChange={(e) => setObjectivesText(e.target.value)}
              className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md p-2.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Creator Profile</span>
          </button>
        </form>

        {/* Security & Autonomy Boundaries */}
        <form
          onSubmit={handleSaveSecurity}
          className="lg:col-span-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Security & Autonomy Boundaries
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Core safety policies cannot be disabled by ELYON or autonomous agents.
              </p>
            </div>
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="sandbox-timeout" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Sandbox Timeout (100–800 ms)
              </label>
              <input
                id="sandbox-timeout"
                type="number"
                min={100}
                max={800}
                value={sandboxTimeoutMs}
                onChange={(e) => setSandboxTimeoutMs(Number(e.target.value))}
                className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1.5 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="max-agents" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Max Agents per Task (1–5)
              </label>
              <input
                id="max-agents"
                type="number"
                min={1}
                max={5}
                value={maxAgentsPerTask}
                onChange={(e) => setMaxAgentsPerTask(Number(e.target.value))}
                className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1.5 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={requireSkillApproval}
              onChange={(e) => setRequireSkillApproval(e.target.checked)}
              className="rounded border-slate-400 dark:border-slate-600"
            />
            <span>Require Creator approval before executing newly created skills</span>
          </label>

          <ul className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs font-mono text-slate-600 dark:text-slate-400">
            <li className="text-emerald-700 dark:text-emerald-400">LOCKED · Zero external API keys or paid AI credentials</li>
            <li className="text-emerald-700 dark:text-emerald-400">LOCKED · Private / loopback / metadata network SSRF guard active</li>
            <li className="text-emerald-700 dark:text-emerald-400">LOCKED · robots.txt compliance & rate limiting enforced</li>
            <li className="text-emerald-700 dark:text-emerald-400">LOCKED · Creator approval required for self-improvement deployment</li>
          </ul>

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-sky-500"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Update Boundary Parameters</span>
          </button>
        </form>
      </div>

      {/* Backup, Restore & Controlled Birth Reset */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Persistent SQLite Backup, Restore & Lifecycle Reset
        </h3>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleDownloadBackup()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-sky-500 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Memory Backup (JSON)</span>
          </button>

          <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-sky-500 cursor-pointer whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            <span>Restore Memory Backup</span>
            <input type="file" accept="application/json" onChange={handleRestoreFile} className="sr-only" />
          </label>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-rose-300 dark:border-rose-800/80 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Re-Initialize to Stage 0 (Birth)</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleReset()}
                className="px-3.5 py-2 text-xs font-medium rounded-md bg-rose-600 text-white hover:bg-rose-500 whitespace-nowrap"
              >
                Confirm Creator Reset to Birth
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
