import React, { useEffect, useState } from 'react';
import { api } from '../api';
import type { AgentRun } from '../core/types';
import { Play, Users } from 'lucide-react';

interface AgentLaboratoryViewProps {
  onDataChanged: () => void;
}

export function AgentLaboratoryView({ onDataChanged }: AgentLaboratoryViewProps) {
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [taskTitle, setTaskTitle] = useState('Research the evolution of Artificial Intelligence');
  const [topic, setTopic] = useState('Artificial Intelligence');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const res = await api.getAgents();
    setRuns(res.runs);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !topic.trim()) return;
    setRunning(true);
    setError(null);
    try {
      await api.runAgents(taskTitle, topic);
      await load();
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Internal Multi-Agent Orchestration Framework
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Bounded agent allocation (max 5 agents: Researcher, Science Analyst, Verification, Synthesis, Critic). Simple tasks execute directly without unnecessary agent spawning.
          </p>
        </div>

        <form onSubmit={handleRun} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5">
            <label htmlFor="agent-task-title" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
              Mission Objective
            </label>
            <input
              id="agent-task-title"
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="md:col-span-4">
            <label htmlFor="agent-topic" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
              Target Subject
            </label>
            <input
              id="agent-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="md:col-span-3 flex items-end">
            <button
              type="submit"
              disabled={running}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 disabled:opacity-50 whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              <span>{running ? 'Coordinating Agents...' : 'Dispatch Mission'}</span>
            </button>
          </div>
        </form>

        {error && <p className="text-xs text-rose-700 dark:text-rose-400">{error}</p>}
      </section>

      {runs.length === 0 ? (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-8 text-center text-sm text-slate-600 dark:text-slate-400">
          No multi-agent runs executed yet. Dispatch a mission above to observe bounded delegation, structured inter-agent messages, verification, and critic review.
        </div>
      ) : (
        <div className="space-y-5">
          {runs.map((run) => (
            <article
              key={run.id}
              className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {run.taskTitle}
                  </h3>
                  <p className="text-xs font-mono text-slate-600 dark:text-slate-400 mt-0.5 tabular-nums">
                    Topic: {run.topic} · Complexity: {run.complexity} · Agents ({run.agentsSpawned.length}):{' '}
                    {run.agentsSpawned.join(', ')}
                  </p>
                </div>
                <div className="text-right font-mono text-xs tabular-nums">
                  <div className="text-emerald-700 dark:text-emerald-400">{run.status}</div>
                  <div className="text-slate-500">
                    {run.durationMs} ms · Reward {run.rewardScore >= 0 ? `+${run.rewardScore}` : run.rewardScore}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                {run.messages.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-md bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800/80 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-mono">
                      <span className="text-sky-700 dark:text-sky-400 font-semibold flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" />
                        <span>{m.agentRole}</span>
                      </span>
                      <span className="text-slate-500 tabular-nums">Confidence {Math.round(m.confidence * 100)}%</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">Objective: {m.objective}</p>
                    <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{m.content}</p>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-mono text-slate-600 dark:text-slate-400 mb-1">Aggregated Synthesis</p>
                <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {run.finalSynthesis}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
