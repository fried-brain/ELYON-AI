import type { SystemSnapshot } from '../core/types';
import { EpistemicLabel } from './EpistemicLabel';
import type { LabViewId } from './Layout';
import { ArrowRight, CheckCircle2, Circle } from 'lucide-react';

interface DashboardViewProps {
  snapshot: SystemSnapshot;
  onNavigate: (view: LabViewId) => void;
  onRunCycle: () => void;
  runningCycle: boolean;
}

export function DashboardView({ snapshot, onNavigate, onRunCycle, runningCycle }: DashboardViewProps) {
  const { identity, currentStage, stages, metrics, coreSubjects, recentDiscoveries, growthSeries, scheduler } = snapshot;

  // Build crisp SVG line chart coordinates for knowledge growth
  const chartW = 520;
  const chartH = 140;
  const padX = 28;
  const padY = 18;
  const maxVal = Math.max(4, ...growthSeries.map((p) => Math.max(p.records, p.vocabulary)));
  const pointsRecords = growthSeries
    .map((p, i) => {
      const x = padX + (growthSeries.length <= 1 ? 0 : (i / (growthSeries.length - 1)) * (chartW - padX * 2));
      const y = chartH - padY - (p.records / maxVal) * (chartH - padY * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const pointsVocab = growthSeries
    .map((p, i) => {
      const x = padX + (growthSeries.length <= 1 ? 0 : (i / (growthSeries.length - 1)) * (chartW - padX * 2));
      const y = chartH - padY - (p.vocabulary / maxVal) * (chartH - padY * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="space-y-8">
      {/* Primary Identity & Active Developmental Objective Header */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400 font-mono">
              <span className="text-sky-700 dark:text-sky-400 font-semibold">
                {currentStage.code} — {currentStage.name}
              </span>
              <span aria-hidden="true">·</span>
              <span>Identity: {identity.name}</span>
              <span aria-hidden="true">·</span>
              <span>Creator: {identity.creator}</span>
              <span aria-hidden="true">·</span>
              <span>Initialized {new Date(identity.initializedAt).toLocaleDateString()}</span>
            </div>
            <h2 className="font-display text-2xl lg:text-3xl font-semibold text-slate-900 dark:text-slate-50 tracking-tight">
              Developmental Intelligence Laboratory
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {identity.nature} Active objective:{' '}
              <span className="text-slate-900 dark:text-slate-100">{identity.firstLearningObjective}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('consciousness')}
              className="px-4 py-2 text-sm font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-500 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              Open Consciousness Interface
            </button>
            <button
              type="button"
              onClick={() => onNavigate('research')}
              className="px-4 py-2 text-sm font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-500 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              Public Web Research
            </button>
          </div>
        </div>

        {/* Measured KPI Strip */}
        <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-6">
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-400">Knowledge Records</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
              {metrics.totalKnowledgeRecords}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {metrics.verifiedKnowledgeRecords} verified/known
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-400">Knowledge Graph</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
              {metrics.graphEdges}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">concept relations</p>
          </div>
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-400">Vocabulary</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
              {metrics.vocabularySize}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">terms indexed</p>
          </div>
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-400">Skills Mastered</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
              {metrics.skillsMastered}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              of {metrics.skillsCreated} created
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-400">Experiments</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
              {metrics.experimentsConducted}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {metrics.agentRunsCompleted} agent runs
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-400">Evaluation Accuracy</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
              {metrics.learningAccuracy === null ? '—' : `${metrics.learningAccuracy}%`}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              reward score: {metrics.reinforcementScore >= 0 ? `+${metrics.reinforcementScore}` : metrics.reinforcementScore}
            </p>
          </div>
        </div>
      </section>

      {/* Developmental Lifecycle Milestones (Stages 0 - 5) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Developmental Lifecycle
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Advancement requires measurable demonstrated capabilities in SQLite memory, evaluation, and sandboxed testing.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            Current: {currentStage.code} ({currentStage.name})
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {stages.map((stage) => {
            const isCurrent = stage.id === currentStage.id;
            return (
              <div
                key={stage.id}
                className={`rounded-lg border p-4 bg-white dark:bg-[#0F141E] ${
                  isCurrent
                    ? 'border-sky-500/80 dark:border-sky-500/70'
                    : stage.unlocked
                    ? 'border-emerald-300 dark:border-emerald-800/70'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">{stage.code}</span>
                  <span
                    className={`font-mono text-xs ${
                      isCurrent
                        ? 'text-sky-700 dark:text-sky-400'
                        : stage.unlocked
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {isCurrent ? 'ACTIVE' : stage.unlocked ? 'UNLOCKED' : 'LOCKED'}
                  </span>
                </div>
                <h4 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {stage.name}
                </h4>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{stage.objective}</p>

                <ul className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-1.5">
                  {stage.criteria.map((c) => (
                    <li key={c.id} className="flex items-start justify-between gap-2 text-xs">
                      <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                        {c.met ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <Circle className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600 shrink-0" />
                        )}
                        <span>{c.label}</span>
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        {c.current}/{c.target}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* Knowledge Growth Chart + Recent Discoveries */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Knowledge &amp; Vocabulary Growth
              </h3>
              <div className="flex items-center gap-4 text-xs font-mono">
                <span className="text-sky-700 dark:text-sky-400">— Records</span>
                <span className="text-emerald-700 dark:text-emerald-400">--- Vocabulary</span>
              </div>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Real acquisition telemetry tracked across learning cycles in local SQLite storage.
            </p>
          </div>

          <div className="mt-4">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-40 overflow-visible"
              role="img"
              aria-label="Knowledge and vocabulary growth curve"
            >
              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const y = chartH - padY - frac * (chartH - padY * 2);
                return (
                  <line
                    key={frac}
                    x1={padX}
                    y1={y}
                    x2={chartW - padX}
                    y2={y}
                    className="stroke-slate-200 dark:stroke-slate-800"
                    strokeWidth="1"
                  />
                );
              })}
              <line
                x1={padX}
                y1={chartH - padY}
                x2={chartW - padX}
                y2={chartH - padY}
                className="stroke-slate-300 dark:stroke-slate-700"
                strokeWidth="1"
              />
              {growthSeries.length > 1 && (
                <>
                  <polyline
                    fill="none"
                    className="stroke-sky-600 dark:stroke-sky-400"
                    strokeWidth="2"
                    points={pointsRecords}
                  />
                  <polyline
                    fill="none"
                    className="stroke-emerald-600 dark:stroke-emerald-400"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                    points={pointsVocab}
                  />
                </>
              )}
              {growthSeries.map((p, i) => {
                const x = padX + (growthSeries.length <= 1 ? 0 : (i / (growthSeries.length - 1)) * (chartW - padX * 2));
                const y = chartH - padY - (p.records / maxVal) * (chartH - padY * 2);
                return <circle key={p.label + i} cx={x} cy={y} r="3" className="fill-sky-600 dark:fill-sky-400" />;
              })}
            </svg>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>
              Last autonomous cycle:{' '}
              <span className="text-slate-900 dark:text-slate-200">{scheduler.lastSummary ?? 'No cycles executed yet'}</span>
            </span>
            <button
              type="button"
              onClick={onRunCycle}
              disabled={runningCycle}
              className="text-sky-700 dark:text-sky-400 hover:text-sky-600 dark:hover:text-sky-300 font-medium whitespace-nowrap ml-3"
            >
              {runningCycle ? 'Running...' : 'Run next cycle'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Recent Semantic Memory Records
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('memory')}
              className="inline-flex items-center gap-1 text-xs text-sky-700 dark:text-sky-400 hover:text-sky-600 dark:hover:text-sky-300 whitespace-nowrap"
            >
              <span>Explore all memory</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-3 divide-y divide-slate-200/80 dark:divide-slate-800/80 flex-1">
            {recentDiscoveries.map((rec) => (
              <div key={rec.id} className="py-2.5 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{rec.concept}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1 mt-0.5">{rec.summary}</p>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono truncate">
                    {rec.domain} · {rec.source}
                  </p>
                </div>
                <EpistemicLabel status={rec.epistemicStatus} confidence={rec.confidence} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Core Subject Interests Coverage */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Core Subject Exploration Priorities
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              15 priority exploration domains — zero preloaded encyclopedic data; coverage grows only as ELYON researches them.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('learning')}
            className="text-xs text-sky-700 dark:text-sky-400 hover:text-sky-600 dark:hover:text-sky-300 font-medium whitespace-nowrap"
          >
            Manage Learning Queue
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2.5">
          {coreSubjects.map((subj) => (
            <div
              key={subj.name}
              className="flex items-center justify-between py-2 border-b border-slate-200/80 dark:border-slate-800/70 text-sm"
            >
              <span className="text-slate-800 dark:text-slate-200 truncate pr-3">{subj.name}</span>
              <span className="font-mono text-xs tabular-nums shrink-0 text-slate-600 dark:text-slate-400">
                {subj.recordsCount} ·{' '}
                <span
                  className={
                    subj.status === 'UNEXPLORED'
                      ? 'text-slate-500'
                      : subj.status === 'BEGINNING'
                      ? 'text-sky-700 dark:text-sky-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }
                >
                  {subj.status}
                </span>
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
