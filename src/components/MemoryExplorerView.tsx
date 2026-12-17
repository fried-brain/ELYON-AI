import { useEffect, useState } from 'react';
import { api } from '../api';
import type { GraphEdge, KnowledgeRecord, MemoryEntry, MemoryLayer } from '../core/types';
import { EpistemicLabel } from './EpistemicLabel';
import { Check, ExternalLink, Layers, Search } from 'lucide-react';

interface MemoryExplorerViewProps {
  onDataChanged: () => void;
}

const LAYERS: { id: MemoryLayer; code: string; label: string; desc: string }[] = [
  { id: 'WORKING', code: 'M1', label: 'Working Memory', desc: 'Temporary active tasks, questions, and intermediate reasoning.' },
  { id: 'EPISODIC', code: 'M2', label: 'Episodic Memory', desc: 'Chronological learning experiences, experiments, and research runs.' },
  { id: 'SEMANTIC', code: 'M3', label: 'Semantic Memory', desc: 'Established facts, sources, confidence, verification, and contradictions.' },
  { id: 'PROCEDURAL', code: 'M4', label: 'Procedural Memory', desc: 'Skills, sandboxed algorithms, and deployed optimizations.' },
  { id: 'METACOGNITIVE', code: 'M5', label: 'Metacognitive Memory', desc: 'Self-assessment results, uncertainties, and consolidation logs.' },
  { id: 'KNOWLEDGE_GRAPH', code: 'M6', label: 'Knowledge Graph', desc: 'Interconnected SQLite relationship triples and weights.' },
];

export function MemoryExplorerView({ onDataChanged }: MemoryExplorerViewProps) {
  const [activeLayer, setActiveLayer] = useState<MemoryLayer>('SEMANTIC');
  const [searchQuery, setSearchQuery] = useState('');
  const [records, setRecords] = useState<KnowledgeRecord[]>([]);
  const [entries, setEntries] = useState<MemoryEntry[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [layerCounts, setLayerCounts] = useState<Record<MemoryLayer, number>>({
    WORKING: 0,
    EPISODIC: 0,
    SEMANTIC: 0,
    PROCEDURAL: 0,
    METACOGNITIVE: 0,
    KNOWLEDGE_GRAPH: 0,
  });
  const [consolidating, setConsolidating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadLayerSummary = async () => {
    const [allMem, graphRes] = await Promise.all([api.getMemory(), api.getGraph()]);
    const counts: Record<MemoryLayer, number> = {
      WORKING: 0,
      EPISODIC: 0,
      SEMANTIC: allMem.knowledgeCount,
      PROCEDURAL: 0,
      METACOGNITIVE: 0,
      KNOWLEDGE_GRAPH: allMem.edgeCount,
    };
    for (const e of allMem.entries) {
      counts[e.layer] = (counts[e.layer] ?? 0) + 1;
    }
    setLayerCounts(counts);
    setEdges(graphRes.edges);
  };

  const loadSemantic = async (q: string) => {
    const res = await api.getKnowledge(q);
    setRecords(res.records);
  };

  const loadMemoryLayer = async (layer: Exclude<MemoryLayer, 'KNOWLEDGE_GRAPH'>) => {
    const res = await api.getMemory(layer);
    setEntries(res.entries);
  };

  useEffect(() => {
    void loadLayerSummary();
  }, []);

  useEffect(() => {
    if (activeLayer === 'SEMANTIC') {
      void loadSemantic(searchQuery);
    } else if (activeLayer === 'KNOWLEDGE_GRAPH') {
      void loadLayerSummary();
    } else {
      void loadMemoryLayer(activeLayer);
    }
  }, [activeLayer, searchQuery]);

  const handleConsolidate = async () => {
    setConsolidating(true);
    try {
      const res = await api.consolidateMemory();
      setNotice(res.summary);
      await loadLayerSummary();
      if (activeLayer === 'METACOGNITIVE') await loadMemoryLayer('METACOGNITIVE');
      onDataChanged();
    } finally {
      setConsolidating(false);
    }
  };

  const handleVerifyRecord = async (rec: KnowledgeRecord) => {
    await api.reviseKnowledge(rec.id, {
      verificationStatus: 'VERIFIED',
      epistemicStatus: 'VERIFIED',
      confidence: Math.max(rec.confidence, 0.9),
    });
    setNotice(`Creator Aman Verma verified knowledge record "${rec.concept}".`);
    await loadSemantic(searchQuery);
    await loadLayerSummary();
    onDataChanged();
  };

  const filteredEdges = searchQuery.trim()
    ? edges.filter(
        (e) =>
          e.sourceConcept.toLowerCase().includes(searchQuery.toLowerCase()) ||
          e.targetConcept.toLowerCase().includes(searchQuery.toLowerCase()) ||
          e.relation.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : edges;

  return (
    <div className="space-y-6">
      {/* 6-Layer Architecture Overview Strip */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {LAYERS.map((layer) => {
          const active = activeLayer === layer.id;
          return (
            <button
              key={layer.id}
              type="button"
              onClick={() => setActiveLayer(layer.id)}
              className={`text-left p-3.5 rounded-lg border transition-colors ${
                active
                  ? 'border-sky-500/80 bg-sky-50 dark:bg-sky-500/10'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] hover:border-slate-400 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between font-mono text-xs">
                <span className={active ? 'text-sky-700 dark:text-sky-400 font-semibold' : 'text-slate-500'}>
                  {layer.code}
                </span>
                <span className="text-slate-900 dark:text-slate-200 tabular-nums font-semibold">
                  {layerCounts[layer.id]}
                </span>
              </div>
              <p className="mt-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{layer.label}</p>
            </button>
          );
        })}
      </section>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Active Layer:{' '}
          <span className="text-slate-900 dark:text-slate-200 font-medium">
            {LAYERS.find((l) => l.id === activeLayer)?.code} · {LAYERS.find((l) => l.id === activeLayer)?.label}
          </span>{' '}
          — {LAYERS.find((l) => l.id === activeLayer)?.desc}
        </p>

        <button
          type="button"
          onClick={() => void handleConsolidate()}
          disabled={consolidating}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-sky-500 whitespace-nowrap self-start sm:self-auto"
        >
          <Layers className="w-3.5 h-3.5" />
          <span>{consolidating ? 'Consolidating...' : 'Run Memory Consolidation'}</span>
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-md border border-sky-200 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/25 text-xs text-sky-900 dark:text-sky-200">
          {notice}
        </div>
      )}

      {/* Semantic Memory + SQLite FTS5 Full-Text Search */}
      {activeLayer === 'SEMANTIC' && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Semantic Memory — SQLite FTS5 Indexed Records ({records.length})
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Every record tracks unique ID, source, acquisition date, confidence, verification status, related concepts, contradictions, and last review date.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Full-text search memory..."
                aria-label="Search semantic memory"
                className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {records.length === 0 ? (
              <p className="py-6 text-sm text-slate-600 dark:text-slate-400">No semantic memory records match your query.</p>
            ) : (
              records.map((rec) => (
                <article key={rec.id} className="py-4 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {rec.concept}
                        </h3>
                        <span className="font-mono text-xs text-slate-500">{rec.id}</span>
                      </div>
                      <p className="text-xs text-slate-500 font-mono mt-0.5 tabular-nums">
                        {rec.domain} · {rec.sourceType} · {rec.verificationStatus} · Acquired{' '}
                        {new Date(rec.acquisitionDate).toLocaleDateString()} · Reviewed{' '}
                        {new Date(rec.lastReviewedDate).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <EpistemicLabel status={rec.epistemicStatus} confidence={rec.confidence} />
                      {rec.sourceType !== 'IDENTITY' && rec.verificationStatus !== 'VERIFIED' && (
                        <button
                          type="button"
                          onClick={() => void handleVerifyRecord(rec)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 whitespace-nowrap"
                        >
                          <Check className="w-3 h-3" />
                          <span>Verify</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{rec.summary}</p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span>
                      Source: <span className="text-slate-800 dark:text-slate-300">{rec.source}</span>
                    </span>
                    {rec.sourceUrl && (rec.sourceUrl.startsWith('https://') || rec.sourceUrl.startsWith('http://')) && (
                      <a
                        href={rec.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400 hover:text-sky-600 dark:hover:text-sky-300"
                      >
                        <span>Reference</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {rec.relatedConcepts.length > 0 && (
                      <span>
                        Related: <span className="text-slate-800 dark:text-slate-300">{rec.relatedConcepts.join(', ')}</span>
                      </span>
                    )}
                  </div>
                  {rec.contradictions.length > 0 && (
                    <p className="text-xs text-rose-700 dark:text-rose-400">
                      Contradiction flagged: {rec.contradictions.join(' ')}
                    </p>
                  )}
                </article>
              ))
            )}
          </div>
        </section>
      )}

      {/* Layer 6: Knowledge Graph Relationship Index Table */}
      {activeLayer === 'KNOWLEDGE_GRAPH' && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Memory 6 — Knowledge Graph Relationship Index ({filteredEdges.length})
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Indexed subject → predicate → object edges stored in SQLite with reinforcement weights.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Query relationships..."
                aria-label="Query graph relationships"
                className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-mono">
                <tr>
                  <th className="py-2 pr-4">Source Concept</th>
                  <th className="py-2 pr-4">Predicate</th>
                  <th className="py-2 pr-4">Target Concept</th>
                  <th className="py-2 pr-4 text-right">Weight</th>
                  <th className="py-2 text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/60">
                {filteredEdges.map((edge) => (
                  <tr key={edge.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/25">
                    <td className="py-2.5 pr-4 text-slate-900 dark:text-slate-100 font-medium">{edge.sourceConcept}</td>
                    <td className="py-2.5 pr-4 font-mono text-sky-700 dark:text-sky-400">{edge.relation}</td>
                    <td className="py-2.5 pr-4 text-slate-800 dark:text-slate-200">{edge.targetConcept}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {edge.weight.toFixed(2)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-500">
                      {new Date(edge.createdAt).toLocaleTimeString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Working, Episodic, Procedural, Metacognitive Layers */}
      {activeLayer !== 'SEMANTIC' && activeLayer !== 'KNOWLEDGE_GRAPH' && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {LAYERS.find((l) => l.id === activeLayer)?.label} ({entries.length})
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">{LAYERS.find((l) => l.id === activeLayer)?.desc}</p>
          </div>
          {entries.length === 0 ? (
            <p className="py-6 text-sm text-slate-600 dark:text-slate-400">No records stored in this memory layer yet.</p>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {entries.map((entry) => (
                <article key={entry.id} className="py-3.5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-medium text-slate-900 dark:text-slate-100">{entry.title}</h3>
                      <span className="font-mono text-xs text-slate-500">{entry.id}</span>
                    </div>
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      Conf {Math.round(entry.confidence * 100)}% · {new Date(entry.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{entry.content}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
