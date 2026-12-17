import React, { useEffect, useState } from 'react';
import { api } from '../api';
import type { ResearchQueueItem, ResearchSourceRecord } from '../core/types';
import { Clock, ExternalLink, Globe, Play, Plus, ShieldCheck, Sparkles } from 'lucide-react';
import { ActiveLearningQueuePanel } from './ActiveLearningQueuePanel';

interface InternetResearchViewProps {
  onDataChanged: () => void;
}

type QueueFilter = 'ALL' | 'PENDING' | 'COMPLETED' | 'BLOCKED';

export function InternetResearchView({ onDataChanged }: InternetResearchViewProps) {
  const [queue, setQueue] = useState<ResearchQueueItem[]>([]);
  const [sources, setSources] = useState<ResearchSourceRecord[]>([]);
  const [rateLimits, setRateLimits] = useState<{ host: string; retryInSec: number; consecutive429s: number }[]>([]);
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('ALL');
  const [topic, setTopic] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [running, setRunning] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const res = await api.getResearch();
    setQueue(res.queue);
    setSources(res.sources);
    setRateLimits(res.rateLimits ?? []);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleActiveLearningChanged = () => {
    void load();
    onDataChanged();
  };

  const handleResearchNow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() && !targetUrl.trim()) return;
    setRunning(true);
    setError(null);
    setBanner(null);
    try {
      const res = await api.runResearch({
        topic: topic.trim() || targetUrl.trim(),
        targetUrl: targetUrl.trim() || null,
      });
      setTopic('');
      setTargetUrl('');
      setBanner(
        res.recordsCreated.length > 0
          ? `Acquired "${res.recordsCreated[0].concept}" (${res.recordsCreated[0].epistemicStatus}) from ${res.sourcesChecked.length} public source(s), +${res.edgesAdded} graph edges, +${res.vocabularyLearned} vocabulary terms.`
          : `Research finished with limitation: ${res.limitationNote ?? 'No accessible public content retrieved.'}`
      );
      await load();
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRunning(false);
    }
  };

  const handleQueueOnly = async () => {
    if (!topic.trim() && !targetUrl.trim()) return;
    setError(null);
    try {
      await api.queueResearch({
        topic: topic.trim() || targetUrl.trim(),
        targetUrl: targetUrl.trim() || null,
        reason: 'Queued by Creator Aman Verma for public research.',
      });
      setTopic('');
      setTargetUrl('');
      setBanner('Topic added to Research Queue.');
      await load();
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleRunQueueItem = async (item: ResearchQueueItem) => {
    setBusyItemId(item.id);
    setError(null);
    setBanner(null);
    try {
      const res = await api.runResearch({
        topic: item.topic,
        targetUrl: item.targetUrl,
        queueItemId: item.id,
      });
      setBanner(
        res.recordsCreated.length > 0
          ? `Completed "${item.topic}": ${res.sourcesChecked.length} source(s) checked, ${res.recordsCreated.length} knowledge record(s) stored.`
          : `Queue item "${item.topic}" recorded limitation: ${res.limitationNote ?? 'Blocked or empty.'}`
      );
      await load();
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyItemId(null);
    }
  };

  const handleCleanQueue = async () => {
    setCleaning(true);
    setError(null);
    setBanner(null);
    try {
      const res = await api.cleanupResearchQueue();
      const total = res.removedDuplicates + res.removedInvalid + res.removedCuriosity;
      setBanner(
        total > 0
          ? `Queue cleaned: removed ${res.removedDuplicates} duplicate(s), ${res.removedInvalid} noisy queue item(s), and ${res.removedCuriosity} noisy curiosity question(s).`
          : 'Research queue is already deduplicated and clean.'
      );
      await load();
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCleaning(false);
    }
  };

  const counts = {
    ALL: queue.length,
    PENDING: queue.filter((q) => q.status === 'PENDING' || q.status === 'RUNNING').length,
    COMPLETED: queue.filter((q) => q.status === 'COMPLETED').length,
    BLOCKED: queue.filter((q) => q.status === 'BLOCKED' || q.status === 'FAILED').length,
  };

  const filteredQueue = queue.filter((item) => {
    if (queueFilter === 'ALL') return true;
    if (queueFilter === 'PENDING') return item.status === 'PENDING' || item.status === 'RUNNING';
    if (queueFilter === 'COMPLETED') return item.status === 'COMPLETED';
    return item.status === 'BLOCKED' || item.status === 'FAILED';
  });

  return (
    <div className="space-y-6">
      {/* Direct Public Research & HTML Parser Launcher */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Public Internet Research &amp; Source Verification
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Zero API keys. Queries Wikipedia full-text search, Wikidata, OpenAlex scholarly abstracts, or permitted public URLs with SSRF &amp; robots.txt enforcement.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            <ShieldCheck className="w-4 h-4" />
            <span>robots.txt &amp; SSRF Guard Active</span>
          </div>
        </div>

        <form onSubmit={handleResearchNow} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4">
            <label htmlFor="research-topic" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
              Research Topic
            </label>
            <input
              id="research-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Solar System, DNA, Software engineering"
              className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
            />
          </div>
          <div className="md:col-span-5">
            <label htmlFor="research-url" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
              Optional Direct Public URL (HTML Parser)
            </label>
            <input
              id="research-url"
              type="url"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://en.wikipedia.org/wiki/Information (optional)"
              className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
            />
          </div>
          <div className="md:col-span-3 flex items-end gap-2">
            <button
              type="submit"
              disabled={running || (!topic.trim() && !targetUrl.trim())}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 disabled:opacity-50 whitespace-nowrap"
            >
              <Globe className="w-4 h-4" />
              <span>{running ? 'Fetching...' : 'Research Now'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleQueueOnly()}
              disabled={!topic.trim() && !targetUrl.trim()}
              aria-label="Add to queue"
              className="inline-flex items-center justify-center p-2 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500 disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </form>

        {rateLimits.length > 0 && (
          <div className="p-3 rounded-md border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/25 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <Clock className="w-4 h-4 shrink-0" />
            <span>
              Polite rate-limit cooldown active:{' '}
              {rateLimits.map((r) => `${r.host} (retry in ${r.retryInSec}s)`).join(', ')}. Fallback public sources remain active.
            </span>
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
      </section>

      {/* Active Learning Uncertainty Prioritization Queue */}
      <ActiveLearningQueuePanel onDataChanged={handleActiveLearningChanged} />

      {/* Research Queue */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Autonomous Research Queue ({filteredQueue.length}
            {queueFilter !== 'ALL' ? ` / ${queue.length}` : ''})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'PENDING', 'COMPLETED', 'BLOCKED'] as QueueFilter[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setQueueFilter(tab)}
                className={`px-2.5 py-1 rounded text-xs font-mono transition-colors ${
                  queueFilter === tab
                    ? 'bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-500/50'
                    : 'bg-slate-50 dark:bg-[#090C12] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab} ({counts[tab]})
              </button>
            ))}
            <button
              type="button"
              onClick={() => void handleCleanQueue()}
              disabled={cleaning}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500 hover:text-sky-700 dark:hover:text-sky-300 disabled:opacity-40 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{cleaning ? 'Cleaning...' : 'Clean Queue'}</span>
            </button>
          </div>
        </div>

        {filteredQueue.length === 0 ? (
          <p className="py-4 text-xs text-slate-600 dark:text-slate-400">No queue entries match the selected status filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[540px]">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-mono">
                <tr>
                  <th className="py-2 pr-4">Topic / URL</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4 text-right">Sources</th>
                  <th className="py-2 pr-4 text-right">Facts</th>
                  <th className="py-2 pr-4 text-right">Conflicts</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/60">
                {filteredQueue.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/25">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{item.topic}</div>
                      <div className="text-slate-500 line-clamp-1">{item.targetUrl ?? item.reason}</div>
                      {item.limitationNote && (
                        <div className="text-amber-700 dark:text-amber-400 mt-0.5">{item.limitationNote}</div>
                      )}
                    </td>
                    <td className="py-3 pr-4 font-mono">
                      <span
                        className={
                          item.status === 'COMPLETED'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : item.status === 'BLOCKED' || item.status === 'FAILED'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-sky-700 dark:text-sky-400'
                        }
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {item.sourcesChecked}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {item.factsExtracted}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {item.conflictsFound}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleRunQueueItem(item)}
                        disabled={busyItemId === item.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500 hover:text-sky-700 dark:hover:text-sky-300 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Play className="w-3 h-3" />
                        <span>{busyItemId === item.id ? 'Running...' : item.status === 'COMPLETED' ? 'Re-verify' : 'Execute'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Retrieved Source Log & Verification Table */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-3">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Retrieved Public Sources &amp; Verification Log ({sources.length})
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Every HTTP retrieval, robots.txt block, citation count, and reliability score is recorded transparently.
          </p>
        </div>

        {sources.length === 0 ? (
          <p className="py-4 text-sm text-slate-600 dark:text-slate-400">
            No external web sources have been retrieved yet. Execute any topic in the Research Queue above to fetch live public resources.
          </p>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/70">
            {sources.map((src) => (
              <div key={src.id} className="py-3 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{src.title}</span>
                    {(src.url.startsWith('https://') || src.url.startsWith('http://')) && (
                      <a
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-sky-700 dark:text-sky-400 hover:text-sky-600 dark:hover:text-sky-300 shrink-0"
                      >
                        <span>{src.domain}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <div className="flex items-center gap-3 font-mono text-xs tabular-nums shrink-0">
                    <span className={src.status === 'SUCCESS' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>
                      {src.status} {src.httpStatus ? `(${src.httpStatus})` : ''}
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">Rel {Math.round(src.reliabilityScore * 100)}%</span>
                    <span className="text-slate-500">{new Date(src.retrievedAt).toLocaleTimeString()}</span>
                  </div>
                </div>
                {src.excerpt && <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">{src.excerpt}</p>}
                {src.note && <p className="text-xs text-amber-700 dark:text-amber-400">{src.note}</p>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
