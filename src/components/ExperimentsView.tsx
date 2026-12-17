import React, { useEffect, useState } from 'react';
import { api } from '../api';
import type { ExperimentRecord } from '../core/types';
import { FlaskConical, Play } from 'lucide-react';

interface ExperimentsViewProps {
  onDataChanged: () => void;
}

const PRESETS: {
  type: ExperimentRecord['simulationType'];
  label: string;
  hypothesis: string;
  evidence: string;
  defaultParams: Record<string, number>;
}[] = [
  {
    type: 'ORBITAL_INVERSE_SQUARE',
    label: 'Orbital Inverse-Square Law',
    hypothesis: 'Under inverse-square gravity, circular orbital velocity decreases proportionally to 1/sqrt(radius).',
    evidence: 'Numerical centripetal force balance equals theoretical sqrt(M/r) across 8 radii.',
    defaultParams: { centralMass: 4, radius: 2 },
  },
  {
    type: 'LOGISTIC_GROWTH',
    label: 'Logistic Population Carrying Capacity',
    hypothesis: 'A resource-limited population grows rapidly at first and converges asymptotically to carrying capacity K.',
    evidence: 'Observed population approaches K within 12% after 12 discrete time steps.',
    defaultParams: { growthRate: 0.65, carryingCapacity: 100, initialPopulation: 5 },
  },
  {
    type: 'MONTE_CARLO_PI',
    label: 'Monte Carlo Pi Convergence',
    hypothesis: 'Random uniform sampling inside a unit square converges to pi/4 inside the inscribed quarter-circle.',
    evidence: '4 × (inside/total) approaches 3.1416 within error < 0.08.',
    defaultParams: { samples: 6000, seed: 42 },
  },
  {
    type: 'LOGIC_TRUTH_TABLE',
    label: "Boolean Logic Verification (De Morgan's Law)",
    hypothesis: 'For every binary assignment (A, B), !(A && B) is logically equivalent to (!A || !B).',
    evidence: 'All 4/4 exhaustive truth-table assignments match identically.',
    defaultParams: { cases: 4 },
  },
  {
    type: 'SIEVE_COMPLEXITY',
    label: 'Prime Number Theorem Density Check',
    hypothesis: 'Prime count up to N approximates N / ln(N) as N increases.',
    evidence: 'Sieve of Eratosthenes prime count stays within 20% relative error of N / ln(N).',
    defaultParams: { maxN: 5000 },
  },
];

export function ExperimentsView({ onDataChanged }: ExperimentsViewProps) {
  const [experiments, setExperiments] = useState<ExperimentRecord[]>([]);
  const [selectedType, setSelectedType] = useState<ExperimentRecord['simulationType']>('ORBITAL_INVERSE_SQUARE');
  const [hypothesis, setHypothesis] = useState(PRESETS[0].hypothesis);
  const [expectedEvidence, setExpectedEvidence] = useState(PRESETS[0].evidence);
  const [running, setRunning] = useState(false);

  const load = async () => {
    const res = await api.getExperiments();
    setExperiments(res.experiments);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSelectPreset = (type: ExperimentRecord['simulationType']) => {
    setSelectedType(type);
    const preset = PRESETS.find((p) => p.type === type)!;
    setHypothesis(preset.hypothesis);
    setExpectedEvidence(preset.evidence);
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    try {
      const preset = PRESETS.find((p) => p.type === selectedType)!;
      await api.runExperiment({
        simulationType: selectedType,
        hypothesis,
        expectedEvidence,
        parameters: preset.defaultParams,
      });
      await load();
      onDataChanged();
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Hypothesis-Driven Experimental Learning
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Formulate a hypothesis, define falsifiable evidence, run a safe local simulation, compare observations vs predictions, and update Semantic Memory.
          </p>
        </div>

        <form onSubmit={handleRun} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4">
              <label htmlFor="exp-sim" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Safe Local Simulation
              </label>
              <select
                id="exp-sim"
                value={selectedType}
                onChange={(e) => handleSelectPreset(e.target.value as ExperimentRecord['simulationType'])}
                className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {PRESETS.map((p) => (
                  <option key={p.type} value={p.type}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-8">
              <label htmlFor="exp-hyp" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Hypothesis Statement
              </label>
              <input
                id="exp-hyp"
                type="text"
                value={hypothesis}
                onChange={(e) => setHypothesis(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1">
              <label htmlFor="exp-evid" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Supporting Evidence Criterion
              </label>
              <input
                id="exp-evid"
                type="text"
                value={expectedEvidence}
                onChange={(e) => setExpectedEvidence(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={running}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 disabled:opacity-50 whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              <span>{running ? 'Running Simulation...' : 'Execute Experiment'}</span>
            </button>
          </div>
        </form>
      </section>

      {experiments.length === 0 ? (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-8 text-center text-sm text-slate-600 dark:text-slate-400">
          No experiments conducted yet. Execute a safe simulation above to record empirical observations and update ELYON's understanding.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {experiments.map((exp) => {
            const w = 380;
            const h = 110;
            const pad = 16;
            const maxY = Math.max(
              1,
              ...exp.observations.map((o) => Math.max(o.predicted, o.observed))
            );
            const predPts = exp.observations
              .map((o, i) => {
                const x = pad + (i / Math.max(1, exp.observations.length - 1)) * (w - pad * 2);
                const y = h - pad - (o.predicted / maxY) * (h - pad * 2);
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(' ');
            const obsPts = exp.observations
              .map((o, i) => {
                const x = pad + (i / Math.max(1, exp.observations.length - 1)) * (w - pad * 2);
                const y = h - pad - (o.observed / maxY) * (h - pad * 2);
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(' ');

            return (
              <article key={exp.id} className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FlaskConical className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">{exp.title}</h3>
                  </div>
                  <span
                    className={`font-mono text-xs shrink-0 ${
                      exp.supported ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {exp.supported ? 'SUPPORTED' : 'INCONCLUSIVE'}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400">Hypothesis: {exp.hypothesis}</p>

                <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-28 bg-slate-50 dark:bg-[#090C12] rounded border border-slate-200 dark:border-slate-800/80">
                  <polyline
                    fill="none"
                    className="stroke-slate-500 dark:stroke-slate-400"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                    points={predPts}
                  />
                  <polyline
                    fill="none"
                    className="stroke-sky-600 dark:stroke-sky-400"
                    strokeWidth="2"
                    points={obsPts}
                  />
                </svg>

                <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                  <div>
                    <span className="text-slate-500 block">Predicted</span>
                    <span className="text-slate-900 dark:text-slate-200">{exp.predictedValue}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Observed</span>
                    <span className="text-sky-700 dark:text-sky-400">{exp.observedValue}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Error Delta</span>
                    <span className="text-slate-900 dark:text-slate-200">{exp.errorMargin}</span>
                  </div>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed pt-2 border-t border-slate-200 dark:border-slate-800">
                  {exp.conclusion}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
