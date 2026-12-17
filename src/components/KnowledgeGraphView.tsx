import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import type { GraphEdge, KnowledgeRecord } from '../core/types';
import { EpistemicLabel } from './EpistemicLabel';
import { ExternalLink, Plus, Search } from 'lucide-react';

export function KnowledgeGraphView() {
  const [records, setRecords] = useState<KnowledgeRecord[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [srcInput, setSrcInput] = useState('');
  const [relInput, setRelInput] = useState('related_to');
  const [tgtInput, setTgtInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const loadGraph = async () => {
    const res = await api.getGraph();
    setRecords(res.records);
    setEdges(res.edges);
    if (!selectedNode && res.records.length > 0) {
      setSelectedNode(res.records[0].concept);
    }
  };

  useEffect(() => {
    void loadGraph().finally(() => setLoading(false));
  }, []);

  const handleAddEdge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srcInput.trim() || !tgtInput.trim() || !relInput.trim()) return;
    setNotice(null);
    await api.addGraphEdge({
      sourceConcept: srcInput.trim(),
      targetConcept: tgtInput.trim(),
      relation: relInput.trim(),
      weight: 0.85,
    });
    setNotice(`Added relation: ${srcInput.trim()} —[${relInput.trim()}]→ ${tgtInput.trim()}`);
    setSelectedNode(srcInput.trim());
    setSrcInput('');
    setTgtInput('');
    await loadGraph();
  };

  // Build unique graph nodes positioned on clean, staggered concentric rings without overlapping labels
  const { nodes, visibleEdges } = useMemo(() => {
    const recordMap = new Map<string, KnowledgeRecord>();
    for (const r of records) recordMap.set(r.concept.toLowerCase(), r);

    const nodeNames = new Map<string, { name: string; record?: KnowledgeRecord; degree: number }>();
    const addNode = (name: string) => {
      const key = name.toLowerCase();
      if (!nodeNames.has(key)) {
        nodeNames.set(key, { name, record: recordMap.get(key), degree: 0 });
      }
      return nodeNames.get(key)!;
    };

    for (const r of records) addNode(r.concept);
    for (const e of edges) {
      addNode(e.sourceConcept).degree++;
      addNode(e.targetConcept).degree++;
    }

    const q = filter.trim().toLowerCase();
    const filteredList = [...nodeNames.values()]
      .filter((n) => !q || n.name.toLowerCase().includes(q) || (n.record?.domain.toLowerCase().includes(q) ?? false))
      .sort((a, b) => b.degree - a.degree)
      .slice(0, 32);

    const cx = 420;
    const cy = 260;
    const positioned = filteredList.map((n, idx) => {
      if (idx === 0) return { ...n, x: cx, y: cy };
      const ring = idx <= 7 ? 1 : idx <= 19 ? 2 : 3;
      const ringCount =
        ring === 1
          ? Math.min(7, filteredList.length - 1)
          : ring === 2
          ? Math.min(12, filteredList.length - 8)
          : Math.max(1, filteredList.length - 20);
      const posInRing = ring === 1 ? idx - 1 : ring === 2 ? idx - 8 : idx - 20;
      const radius = ring === 1 ? 132 : ring === 2 ? 205 : 258;
      // Stagger angle off vertical axis to prevent label stacking
      const angleOffset = ring === 1 ? -Math.PI / 2 + 0.28 : -Math.PI / 2 + 0.14;
      const angle = (posInRing / Math.max(1, ringCount)) * Math.PI * 2 + angleOffset;
      return {
        ...n,
        x: cx + Math.cos(angle) * radius * 1.38,
        y: cy + Math.sin(angle) * radius * 0.88,
      };
    });

    const nodeLookup = new Map(positioned.map((n) => [n.name.toLowerCase(), n]));
    const visEdges = edges.filter(
      (e) => nodeLookup.has(e.sourceConcept.toLowerCase()) && nodeLookup.has(e.targetConcept.toLowerCase())
    );

    return { nodes: positioned, visibleEdges: visEdges };
  }, [records, edges, filter]);

  const nodePosMap = new Map(nodes.map((n) => [n.name.toLowerCase(), n]));
  const selectedRecord = selectedNode
    ? records.find((r) => r.concept.toLowerCase() === selectedNode.toLowerCase()) ?? null
    : null;
  const selectedEdges = selectedNode
    ? edges.filter(
        (e) =>
          e.sourceConcept.toLowerCase() === selectedNode.toLowerCase() ||
          e.targetConcept.toLowerCase() === selectedNode.toLowerCase()
      )
    : [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Dynamic Knowledge Graph
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                {nodes.length} displayed nodes · {visibleEdges.length} relationships (total {edges.length} in SQLite)
              </p>
            </div>
            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2" />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter concepts..."
                aria-label="Filter graph concepts"
                className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-[#090C12] p-2">
            {loading ? (
              <div className="h-[520px] flex items-center justify-center text-sm text-slate-600 dark:text-slate-400">
                Loading Knowledge Graph from SQLite...
              </div>
            ) : (
              <svg
                viewBox="0 0 840 520"
                className="w-full h-[520px] cursor-crosshair select-none"
                role="img"
                aria-label="Interactive ELYON Knowledge Graph"
                data-testid="knowledge-graph-svg"
              >
                {[130, 260, 390].map((y) => (
                  <line
                    key={`hy-${y}`}
                    x1={0}
                    y1={y}
                    x2={840}
                    y2={y}
                    className="stroke-slate-200/80 dark:stroke-slate-900"
                    strokeWidth="1"
                  />
                ))}
                {[210, 420, 630].map((x) => (
                  <line
                    key={`vx-${x}`}
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={520}
                    className="stroke-slate-200/80 dark:stroke-slate-900"
                    strokeWidth="1"
                  />
                ))}

                {/* Edges */}
                {visibleEdges.map((edge) => {
                  const a = nodePosMap.get(edge.sourceConcept.toLowerCase());
                  const b = nodePosMap.get(edge.targetConcept.toLowerCase());
                  if (!a || !b) return null;
                  const highlighted =
                    selectedNode &&
                    (edge.sourceConcept.toLowerCase() === selectedNode.toLowerCase() ||
                      edge.targetConcept.toLowerCase() === selectedNode.toLowerCase());
                  const mx = a.x * 0.44 + b.x * 0.56;
                  const my = a.y * 0.44 + b.y * 0.56;
                  const labelW = Math.max(46, edge.relation.length * 5.8 + 10);
                  return (
                    <g key={edge.id}>
                      <line
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        className={
                          highlighted
                            ? 'stroke-sky-600 dark:stroke-sky-400'
                            : 'stroke-slate-300 dark:stroke-slate-800'
                        }
                        strokeWidth={highlighted ? 1.8 : 1.1}
                      />
                      {highlighted && (
                        <g>
                          <rect
                            x={mx - labelW / 2}
                            y={my - 9}
                            width={labelW}
                            height={15}
                            rx={3}
                            className="fill-white dark:fill-[#090C12] stroke-slate-300 dark:stroke-slate-800"
                            strokeWidth={0.8}
                          />
                          <text
                            x={mx}
                            y={my + 1.5}
                            textAnchor="middle"
                            className="fill-sky-700 dark:fill-sky-300"
                            fontSize="8.5"
                            fontFamily="IBM Plex Mono, monospace"
                          >
                            {edge.relation}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* Nodes */}
                {nodes.map((node) => {
                  const isSelected = selectedNode?.toLowerCase() === node.name.toLowerCase();
                  const isIdentity = node.record?.sourceType === 'IDENTITY';
                  const fill = isSelected
                    ? '#0284C7'
                    : isIdentity
                    ? '#10B981'
                    : node.record
                    ? '#0EA5E9'
                    : '#64748B';
                  const radius = isSelected ? 10 : isIdentity ? 9 : node.record ? 7 : 5;
                  const shortLabel = node.name.length > 22 ? `${node.name.slice(0, 20)}…` : node.name;
                  return (
                    <g
                      key={node.name}
                      onClick={() => setSelectedNode(node.name)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={radius}
                        fill={fill}
                        className={
                          isSelected
                            ? 'stroke-sky-200 dark:stroke-sky-100'
                            : 'stroke-slate-50 dark:stroke-[#090C12]'
                        }
                        strokeWidth={2}
                      />
                      <text
                        x={node.x}
                        y={node.y + radius + 14}
                        textAnchor="middle"
                        className={
                          isSelected
                            ? 'fill-slate-950 dark:fill-slate-50 font-semibold'
                            : 'fill-slate-700 dark:fill-slate-300'
                        }
                        fontSize="11"
                        fontFamily="DM Sans, sans-serif"
                      >
                        {shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </section>

        {/* Concept Node Inspector */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4">
            <div>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400">Concept Inspector</p>
              <h3 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                {selectedNode ?? 'Select a node'}
              </h3>
            </div>

            {selectedRecord ? (
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <EpistemicLabel status={selectedRecord.epistemicStatus} confidence={selectedRecord.confidence} />
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                    {selectedRecord.verificationStatus}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-300 text-xs leading-relaxed">{selectedRecord.summary}</p>
                <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    Record ID: <span className="font-mono text-slate-800 dark:text-slate-300">{selectedRecord.id}</span>
                  </div>
                  <div>
                    Domain: <span className="text-slate-900 dark:text-slate-200">{selectedRecord.domain}</span>
                  </div>
                  <div>
                    Source: <span className="text-slate-900 dark:text-slate-200">{selectedRecord.source}</span>
                  </div>
                  {selectedRecord.sourceUrl && (
                    <div>
                      <a
                        href={selectedRecord.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400 hover:text-sky-600 dark:hover:text-sky-300"
                      >
                        <span>Open Source URL</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                  <div>
                    Acquired:{' '}
                    <span className="font-mono text-slate-800 dark:text-slate-300">
                      {new Date(selectedRecord.acquisitionDate).toLocaleString()}
                    </span>
                  </div>
                </div>
                {selectedRecord.contradictions.length > 0 && (
                  <div className="p-2.5 rounded border border-rose-300 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-300">
                    Contradictions: {selectedRecord.contradictions.join(' ')}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                This node currently appears as an associated concept target. Researching it directly will populate a full Semantic Memory record.
              </p>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <h4 className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Connected Relationships ({selectedEdges.length})
              </h4>
              {selectedEdges.length === 0 ? (
                <p className="text-xs text-slate-500">No edges recorded for this concept yet.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {selectedEdges.map((e) => (
                    <li
                      key={e.id}
                      className="font-mono text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedNode(
                            e.sourceConcept.toLowerCase() === selectedNode?.toLowerCase()
                              ? e.targetConcept
                              : e.sourceConcept
                          )
                        }
                        className="text-left hover:text-sky-700 dark:hover:text-sky-400 truncate"
                      >
                        {e.sourceConcept} —[{e.relation}]→ {e.targetConcept}
                      </button>
                      <span className="text-slate-500 tabular-nums shrink-0">{e.weight.toFixed(2)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Direct Concept Linking Form */}
          <form
            onSubmit={handleAddEdge}
            className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-4 space-y-2.5"
          >
            <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Link Concepts in SQLite Graph
            </h4>
            <input
              type="text"
              value={srcInput}
              onChange={(e) => setSrcInput(e.target.value)}
              placeholder="Source concept (e.g. Earth)"
              aria-label="Source concept"
              className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
            />
            <input
              type="text"
              value={relInput}
              onChange={(e) => setRelInput(e.target.value)}
              placeholder="Relation (e.g. part_of, orbits)"
              aria-label="Relationship predicate"
              className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
            />
            <input
              type="text"
              value={tgtInput}
              onChange={(e) => setTgtInput(e.target.value)}
              placeholder="Target concept (e.g. Solar System)"
              aria-label="Target concept"
              className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-sky-500"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Relationship Edge</span>
            </button>
            {notice && <p className="text-xs text-sky-700 dark:text-sky-300">{notice}</p>}
          </form>
        </aside>
      </div>
    </div>
  );
}
