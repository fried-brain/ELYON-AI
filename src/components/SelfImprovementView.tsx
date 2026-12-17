import { useEffect, useState } from 'react';
import { api } from '../api';
import type { ImprovementProposal } from '../core/types';
import { CheckCircle2, GitBranch, Play, RotateCcw, Shield } from 'lucide-react';

interface SelfImprovementViewProps {
  onDataChanged: () => void;
}

const SUBSYSTEMS = ['Memory Retrieval', 'NLP Tokenizer', 'Knowledge Graph Traversal'];

export function SelfImprovementView({ onDataChanged }: SelfImprovementViewProps) {
  const [proposals, setProposals] = useState<ImprovementProposal[]>([]);
  const [selectedSubsystem, setSelectedSubsystem] = useState(SUBSYSTEMS[0]);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    const res = await api.getImprovements();
    setProposals(res.proposals);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleBenchmark = async () => {
    setRunning(true);
    setNotice(null);
    try {
      const res = await api.runBenchmark(selectedSubsystem);
      setNotice(
        `Benchmarked "${res.proposal.title}": baseline ${res.proposal.baselineMs} ms → candidate ${res.proposal.candidateMs} ms (${res.proposal.speedupFactor}× speedup). Awaiting Creator approval.`
      );
      await load();
      onDataChanged();
    } finally {
      setRunning(false);
    }
  };

  const handleAction = async (id: string, action: 'APPROVE_DEPLOY' | 'ROLLBACK') => {
    const res = await api.actOnImprovement(id, action);
    setNotice(`Proposal "${res.proposal.title}" updated to ${res.proposal.stage}.`);
    await load();
    onDataChanged();
  };

  return (
    <div className="space-y-6">
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Controlled Self-Improvement Engine
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Pipeline: Observe → Identify → Propose → Implement → Test → Benchmark → Creator Approve → Deploy (with instant rollback).
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            <Shield className="w-3.5 h-3.5" />
            <span>Security Controls Immutable</span>
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
          <select
            value={selectedSubsystem}
            onChange={(e) => setSelectedSubsystem(e.target.value)}
            aria-label="Target subsystem for self-improvement benchmark"
            className="bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            {SUBSYSTEMS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleBenchmark()}
            disabled={running}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 disabled:opacity-50 whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            <span>{running ? 'Running Benchmark...' : 'Observe & Run Controlled Benchmark'}</span>
          </button>
        </div>

        {notice && (
          <div className="p-3 rounded-md border border-sky-200 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/25 text-xs text-sky-900 dark:text-sky-200">
            {notice}
          </div>
        )}
      </section>

      <section className="space-y-4">
        {proposals.length === 0 ? (
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-8 text-center text-sm text-slate-600 dark:text-slate-400">
            No self-improvement benchmarks generated yet. Run a controlled benchmark above to measure actual local runtime timings before proposing changes.
          </div>
        ) : (
          proposals.map((p) => (
            <article key={p.id} className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">{p.title}</h3>
                  </div>
                  <p className="text-xs font-mono text-slate-600 dark:text-slate-400 mt-0.5">
                    Subsystem: {p.targetSubsystem} · Tag: {p.versionTag} · Stage:{' '}
                    <span className={p.stage === 'DEPLOYED' ? 'text-emerald-700 dark:text-emerald-400' : 'text-sky-700 dark:text-sky-400'}>
                      {p.stage}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {p.stage === 'BENCHMARKED' && (
                    <button
                      type="button"
                      onClick={() => void handleAction(p.id, 'APPROVE_DEPLOY')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Creator Approve & Deploy</span>
                    </button>
                  )}
                  {p.stage === 'DEPLOYED' && (
                    <button
                      type="button"
                      onClick={() => void handleAction(p.id, 'ROLLBACK')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-amber-400 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Rollback Version</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800 font-mono text-xs tabular-nums">
                <div>
                  <span className="text-slate-500 block">Baseline Measured</span>
                  <span className="text-lg text-slate-900 dark:text-slate-200">{p.baselineMs} ms</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Candidate Measured</span>
                  <span className="text-lg text-emerald-700 dark:text-emerald-400">{p.candidateMs} ms</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Measured Speedup</span>
                  <span className="text-lg text-sky-700 dark:text-sky-400">{p.speedupFactor}×</span>
                </div>
              </div>

              <p className="text-xs text-slate-700 dark:text-slate-300">{p.observation}</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">Hypothesis: {p.hypothesis}</p>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
