import { useEffect, useState } from 'react';
import { api } from '../api';
import type { EvaluationRun } from '../core/types';
import { Play, Target } from 'lucide-react';

interface EvaluationCenterViewProps {
  onDataChanged: () => void;
}

export function EvaluationCenterView({ onDataChanged }: EvaluationCenterViewProps) {
  const [evaluations, setEvaluations] = useState<EvaluationRun[]>([]);
  const [running, setRunning] = useState(false);

  const load = async () => {
    const res = await api.getEvaluations();
    setEvaluations(res.evaluations);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleRunEval = async () => {
    setRunning(true);
    try {
      await api.runEvaluation();
      await load();
      onDataChanged();
    } finally {
      setRunning(false);
    }
  };

  const latest = evaluations[0] ?? null;

  return (
    <div className="space-y-6">
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Capability Assessment & Reasoning Benchmarks
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Tests recall & provenance, unseen arithmetic/logic, contradiction detection, epistemic honesty, source verification, and procedural skill transfer. Scores are never fabricated.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleRunEval()}
          disabled={running}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 disabled:opacity-50 whitespace-nowrap self-start md:self-auto"
        >
          <Play className="w-4 h-4" />
          <span>{running ? 'Evaluating...' : 'Run Unseen Capability Test'}</span>
        </button>
      </section>

      {!latest ? (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-8 text-center text-sm text-slate-600 dark:text-slate-400">
          No capability assessments have been run yet. Run an evaluation to establish an honest empirical baseline.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Latest Summary & Category Breakdown */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Latest Assessment — {latest.overallScore}% ({latest.correctCount}/{latest.totalQuestions} passed)
                </h3>
              </div>
              <span className="font-mono text-xs text-slate-500">
                {new Date(latest.timestamp).toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {latest.categories.map((cat) => (
                <div key={cat.category} className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-800 dark:text-slate-200 font-medium">{cat.category}</span>
                    <span className="font-mono tabular-nums text-sky-700 dark:text-sky-400">{cat.score}%</span>
                  </div>
                  <div className="h-1.5 bg-slate-200 dark:bg-slate-800 rounded overflow-hidden">
                    <div
                      className={`h-full ${cat.score >= 70 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                      style={{ width: `${cat.score}%` }}
                    />
                  </div>
                  <p className="text-xs font-mono text-slate-500 tabular-nums">
                    {cat.correct} of {cat.total} passed
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Item-by-Item Transparent Exam Log */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-3">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">Detailed Assessment Items</h3>
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {latest.items.map((item) => (
                <div key={item.id} className="py-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-slate-600 dark:text-slate-400">{item.category}</span>
                    <span className={`font-mono font-semibold ${item.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                      {item.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-900 dark:text-slate-100">{item.prompt}</p>
                  <p className="text-slate-700 dark:text-slate-300">
                    ELYON Output: <span className="font-mono text-slate-900 dark:text-slate-200">{item.elyonAnswer}</span>
                  </p>
                  <p className="text-slate-500">
                    Expected: {item.expected} · {item.note}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
