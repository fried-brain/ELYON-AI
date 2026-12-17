import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { ActiveLearningGap, ActiveLearningGapType, ActiveLearningState } from '../core/types';
import { Activity, Loader2, Play, Radar, RefreshCw } from 'lucide-react';

interface ActiveLearningQueuePanelProps {
  onDataChanged: () => void;
  compact?: boolean;
}

const GAP_TYPE_LABEL: Record<ActiveLearningGapType, { label: string; colorClass: string }> = {
  CONTRADICTION: {
    label: 'CONTRADICTION',
    colorClass: 'text-rose-700 dark:text-rose-400',
  },
  LOW_CONFIDENCE: {
    label: 'LOW CONFIDENCE',
    colorClass: 'text-amber-700 dark:text-amber-400',
  },
  UNCORROBORATED: {
    label: 'SINGLE SOURCE',
    colorClass: 'text-amber-700 dark:text-amber-300',
  },
  SPARSE_GRAPH: {
    label: 'SPARSE GRAPH',
    colorClass: 'text-sky-700 dark:text-sky-400',
  },
  OPEN_CURIOSITY: {
    label: 'OPEN CURIOSITY',
    colorClass: 'text-sky-700 dark:text-sky-300',
  },
  UNEXPLORED_DOMAIN: {
    label: 'UNEXPLORED DOMAIN',
    colorClass: 'text-slate-600 dark:text-slate-400',
  },
};

export function ActiveLearningQueuePanel({ onDataChanged, compact = false }: ActiveLearningQueuePanelProps) {
  const [gaps, setGaps] = useState<ActiveLearningGap[]>([]);
  const [state, setState] = useState<ActiveLearningState | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [togglingAuto, setTogglingAuto] = useState(false);
  const [researchingTopic, setResearchingTopic] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wasRunningRef = useRef(false);

  const loadQueue = async (silent = false) => {
    try {
      const res = await api.getActiveLearningQueue();
      setGaps(res.gaps);
      setState(res.state);

      if (wasRunningRef.current && !res.state.running) {
        onDataChanged();
      }
      wasRunningRef.current = res.state.running;
    } catch (err) {
      if (!silent) {
        setError((err as Error).message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadQueue();
  }, []);

  useEffect(() => {
    if (!state?.running) return;
    const timer = window.setInterval(() => {
      void loadQueue(true);
    }, 2500);
    return () => window.clearInterval(timer);
  }, [state?.running]);

  const handleToggleAuto = async () => {
    if (!state || togglingAuto) return;
    setTogglingAuto(true);
    setError(null);
    setBanner(null);
    try {
      const next = !state.autoBackgroundEnabled;
      const res = await api.updateActiveLearningConfig({ autoBackgroundEnabled: next });
      setState(res.state);
      setBanner(
        next
          ? 'Automatic background research for highest-uncertainty gaps is now ON.'
          : 'Automatic background research paused. Uncertainty scanning remains active.'
      );
      await loadQueue(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setTogglingAuto(false);
    }
  };

  const handleScanNow = async () => {
    if (scanning) return;
    setScanning(true);
    setError(null);
    setBanner(null);
    try {
      const res = await api.scanActiveLearningQueue({
        triggerBackground: true,
        forceBackground: true,
      });
      setGaps(res.gaps);
      setState(res.state);
      wasRunningRef.current = res.state.running;

      if (res.scheduledTopic) {
        setBanner(
          `Prioritized ${res.gaps.length} knowledge gap(s)${res.queuedCount > 0 ? `, queued ${res.queuedCount} new task(s)` : ''}, and started background research on "${res.scheduledTopic}".`
        );
      } else if (res.queuedCount > 0) {
        setBanner(`Prioritized ${res.gaps.length} knowledge gap(s) and queued ${res.queuedCount} targeted research task(s).`);
      } else {
        setBanner(`Uncertainty scan complete (${res.gaps.length} prioritized gap(s)).`);
      }
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setScanning(false);
    }
  };

  const handleResearchGap = async (gap: ActiveLearningGap) => {
    setResearchingTopic(gap.topic);
    setError(null);
    setBanner(null);
    try {
      const res = await api.researchActiveLearningGap({
        topic: gap.topic,
        domain: gap.domain,
      });
      setGaps(res.gaps);
      setState(res.state);
      setBanner(
        res.result.recordsCreated.length > 0
          ? `Resolved gap "${gap.topic}": ${res.result.recordsCreated[0].concept} (${res.result.recordsCreated[0].epistemicStatus}), +${res.result.edgesAdded} graph edges, +${res.result.vocabularyLearned} terms.`
          : `Researched "${gap.topic}" with limitation: ${res.result.limitationNote ?? 'No extractable public content found.'}`
      );
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setResearchingTopic(null);
    }
  };

  const visibleGaps = compact ? gaps.slice(0, 5) : gaps.slice(0, 10);

  return (
    <section
      aria-label="Active Learning Prioritization Queue"
      className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Radar className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Active Learning Prioritization Queue
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Continuously ranks ELYON&apos;s highest-uncertainty memory gaps (contradictions, low confidence, uncorroborated facts, sparse graph links) and schedules targeted public research automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleToggleAuto()}
            disabled={togglingAuto || !state}
            aria-pressed={Boolean(state?.autoBackgroundEnabled)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
              state?.autoBackgroundEnabled
                ? 'border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#090C12] text-slate-600 dark:text-slate-400'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Auto-Research Gaps: {state?.autoBackgroundEnabled ? 'On' : 'Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleScanNow()}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
            <span>{scanning ? 'Scanning...' : 'Scan & Prioritize Now'}</span>
          </button>
        </div>
      </div>

      {/* Live background status strip */}
      {state && (state.running || state.lastCompletedSummary || state.totalAutoResolved > 0) && (
        <div
          role="status"
          className="px-3.5 py-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            {state.running ? (
              <>
                <Loader2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 animate-spin shrink-0" />
                <span className="text-slate-800 dark:text-slate-200 truncate">
                  Researching top uncertainty gap in background:{' '}
                  <strong className="font-semibold">{state.activeTopic}</strong>
                </span>
              </>
            ) : (
              <span className="text-slate-600 dark:text-slate-400 truncate">
                {state.lastCompletedSummary ?? 'Active learning monitor ready.'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
            <span>Auto-resolved: {state.totalAutoResolved}</span>
            {state.lastScanAt && (
              <span>Last scan {new Date(state.lastScanAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            )}
          </div>
        </div>
      )}

      {(banner || error) && (
        <div
          className={`p-3 rounded-md border text-xs ${
            error
              ? 'border-rose-300 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300'
              : 'border-sky-200 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/25 text-sky-900 dark:text-sky-200'
          }`}
        >
          {error ?? banner}
        </div>
      )}

      {loading ? (
        <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
          Scoring semantic memory for epistemic uncertainty...
        </p>
      ) : visibleGaps.length === 0 ? (
        <p className="py-4 text-xs text-slate-600 dark:text-slate-400">
          No high-uncertainty knowledge gaps detected right now. Add topics or ask questions to expand ELYON&apos;s learning frontier.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[580px]">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-mono">
              <tr>
                <th className="py-2 pr-3 w-8">#</th>
                <th className="py-2 pr-4">Knowledge Gap &amp; Reasoning</th>
                <th className="py-2 pr-4">Gap Type</th>
                <th className="py-2 pr-4 text-right">Uncertainty</th>
                <th className="py-2 pr-4">Queue</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/60">
              {visibleGaps.map((gap, index) => {
                const meta = GAP_TYPE_LABEL[gap.gapType];
                const isBusy =
                  researchingTopic === gap.topic ||
                  (state?.running && state.activeTopic?.toLowerCase() === gap.topic.toLowerCase());

                return (
                  <tr key={gap.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/25">
                    <td className="py-3 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {index + 1}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-slate-900 dark:text-slate-100">{gap.topic}</span>
                        {gap.domain && (
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            · {gap.domain}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-1">{gap.reason}</p>
                    </td>
                    <td className={`py-3 pr-4 font-mono whitespace-nowrap ${meta.colorClass}`}>
                      {meta.label}
                    </td>
                    <td className="py-3 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex flex-col items-end gap-1">
                        <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {gap.uncertaintyScore}%
                        </span>
                        <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={
                              gap.uncertaintyScore >= 70
                                ? 'h-full bg-rose-500'
                                : gap.uncertaintyScore >= 45
                                ? 'h-full bg-amber-500'
                                : 'h-full bg-sky-500'
                            }
                            style={{ width: `${Math.min(100, Math.max(8, gap.uncertaintyScore))}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4 font-mono whitespace-nowrap">
                      <span
                        className={
                          gap.queuedStatus === 'RUNNING' || isBusy
                            ? 'text-sky-700 dark:text-sky-400'
                            : gap.queuedStatus === 'PENDING'
                            ? 'text-amber-700 dark:text-amber-400'
                            : gap.queuedStatus === 'BLOCKED' || gap.queuedStatus === 'FAILED'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {isBusy ? 'RUNNING' : gap.queuedStatus}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleResearchGap(gap)}
                        disabled={Boolean(researchingTopic) || isBusy}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-sky-500 hover:text-sky-700 dark:hover:text-sky-300 disabled:opacity-40 whitespace-nowrap transition-colors"
                      >
                        {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                        <span>{isBusy ? 'Researching...' : 'Research Now'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
