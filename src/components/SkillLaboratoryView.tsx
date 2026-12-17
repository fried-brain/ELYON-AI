import React, { useEffect, useState } from 'react';
import { api } from '../api';
import type { SkillRecord } from '../core/types';
import { CheckCircle2, Play, RotateCcw, Shield, TestTube2 } from 'lucide-react';

interface SkillLaboratoryViewProps {
  onDataChanged: () => void;
}

interface Blueprint {
  key: string;
  name: string;
  description: string;
  requiredCapabilities: string[];
  inputSchema: string;
  outputSchema: string;
  code: string;
  knownLimitations: string;
}

export function SkillLaboratoryView({ onDataChanged }: SkillLaboratoryViewProps) {
  const [skills, setSkills] = useState<SkillRecord[]>([]);
  const [blueprints, setBlueprints] = useState<Blueprint[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [execInput, setExecInput] = useState('{ "values": [10, 20, 30, 40] }');
  const [execResult, setExecResult] = useState<string | null>(null);
  const [codeDraft, setCodeDraft] = useState('');

  // Custom skill creator fields
  const [customName, setCustomName] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customCode, setCustomCode] = useState(
    'function execute(input) {\n  const n = Number(input.n || 0);\n  return { square: n * n };\n}'
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const res = await api.getSkills();
    setSkills(res.skills);
    setBlueprints(res.blueprints);
    if (!selectedId && res.skills.length > 0) {
      setSelectedId(res.skills[0].id);
      setCodeDraft(res.skills[0].code);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const selected = skills.find((s) => s.id === selectedId) ?? null;

  useEffect(() => {
    if (selected) {
      setCodeDraft(selected.code);
      if (selected.testCases[0]) {
        setExecInput(JSON.stringify(selected.testCases[0].input, null, 2));
      }
      setExecResult(null);
    }
  }, [selected?.id]);

  const handleSynthesizeBlueprint = async (bpKey: string) => {
    setError(null);
    setNotice(null);
    try {
      const res = await api.createSkill({ blueprintKey: bpKey });
      setNotice(`Synthesized skill "${res.skill.name}" v${res.skill.version}. Sandbox tests: ${res.skill.evaluationResults.passed}/${res.skill.evaluationResults.total}.`);
      await load();
      setSelectedId(res.skill.id);
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || !customCode.trim()) return;
    setError(null);
    setNotice(null);
    try {
      const res = await api.createSkill({
        name: customName,
        description: customDesc || 'Custom sandboxed procedural skill',
        inputSchema: '{ "n": number }',
        outputSchema: '{ "square": number }',
        code: customCode,
        testCases: [{ name: 'Default test (n=5)', input: { n: 5 }, expectedOutput: { square: 25 } }],
      });
      setCustomName('');
      setCustomDesc('');
      setNotice(`Created custom skill "${res.skill.name}".`);
      await load();
      setSelectedId(res.skill.id);
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleRunTests = async () => {
    if (!selected) return;
    setError(null);
    setNotice(null);
    try {
      const res = await api.testSkill(selected.id, codeDraft);
      setNotice(
        `Sandbox test run for "${res.skill.name}" v${res.skill.version}: ${res.skill.evaluationResults.passed}/${res.skill.evaluationResults.total} passed (${res.skill.evaluationResults.accuracy}%).`
      );
      await load();
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleApprove = async () => {
    if (!selected) return;
    setError(null);
    setNotice(null);
    try {
      const res = await api.approveSkill(selected.id);
      setNotice(`Creator Aman Verma approved "${res.skill.name}" as MASTERED.`);
      await load();
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleRollback = async () => {
    if (!selected) return;
    setError(null);
    setNotice(null);
    try {
      const res = await api.rollbackSkill(selected.id);
      setNotice(`Rolled back "${res.skill.name}" to v${res.skill.version}.`);
      setCodeDraft(res.skill.code);
      await load();
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleExecute = async () => {
    if (!selected) return;
    setError(null);
    setExecResult(null);
    try {
      const parsed = JSON.parse(execInput) as Record<string, unknown>;
      const res = await api.executeSkill(selected.id, parsed);
      setExecResult(
        res.result.success
          ? `Output (${res.result.durationMs} ms): ${JSON.stringify(res.result.output, null, 2)}`
          : `Error (${res.result.durationMs} ms): ${res.result.error}`
      );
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
              ? 'border-rose-300 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300'
              : 'border-sky-200 dark:border-sky-800/80 bg-sky-50 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200'
          }`}
        >
          {error ?? notice}
        </div>
      )}

      {/* Synthesize from Blueprints */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Autonomous Skill Synthesis &amp; Isolated VM Sandbox
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Skills start unmastered. Every skill must pass static security validation, 100% of sandbox tests (300ms CPU cap), and Creator approval.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            <Shield className="w-3.5 h-3.5" />
            <span>No fs / fetch / process</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {blueprints.map((bp) => {
            const exists = skills.some((s) => s.name === bp.name);
            return (
              <div
                key={bp.key}
                className="border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] rounded-md p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{bp.name}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{bp.description}</p>
                  <p className="text-xs font-mono text-slate-500 mt-2">In: {bp.inputSchema}</p>
                </div>
                <button
                  type="button"
                  disabled={exists}
                  onClick={() => void handleSynthesizeBlueprint(bp.key)}
                  className="w-full py-1.5 px-3 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-sky-500 disabled:opacity-40"
                >
                  {exists ? 'In Skill Registry' : 'Generate & Sandbox-Test Skill'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Skill Registry + Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 space-y-5">
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-4 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Skill Registry ({skills.length})
            </h3>
            {skills.length === 0 ? (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                0 skills created yet. Generate a blueprint skill above or author a custom pure-JS skill below.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {skills.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(s.id)}
                      className={`w-full text-left p-3 rounded-md border transition-colors ${
                        selected?.id === s.id
                          ? 'border-sky-500/80 bg-sky-50 dark:bg-sky-500/10'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] hover:border-slate-400 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{s.name}</span>
                        <span
                          className={`font-mono text-xs shrink-0 ${
                            s.status === 'MASTERED'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : s.status === 'TESTED'
                              ? 'text-sky-700 dark:text-sky-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {s.status}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-slate-500 mt-1 tabular-nums">
                        v{s.version} · Tests {s.evaluationResults.passed}/{s.evaluationResults.total} ({s.evaluationResults.accuracy}%)
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Author Custom Skill */}
          <form
            onSubmit={handleCreateCustom}
            className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-4 space-y-3"
          >
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">Author Custom Skill</h3>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Skill name (e.g. Square Calculator)"
              aria-label="Custom skill name"
              className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
            />
            <input
              type="text"
              value={customDesc}
              onChange={(e) => setCustomDesc(e.target.value)}
              placeholder="Description"
              aria-label="Custom skill description"
              className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
            />
            <textarea
              rows={4}
              value={customCode}
              onChange={(e) => setCustomCode(e.target.value)}
              aria-label="Custom skill JavaScript code"
              className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md p-2.5 text-xs font-mono text-slate-800 dark:text-slate-200"
            />
            <button
              type="submit"
              className="w-full py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-sky-500"
            >
              Register &amp; Test Custom Skill
            </button>
          </form>
        </aside>

        {/* Active Skill Workbench */}
        <section className="lg:col-span-8 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4">
          {!selected ? (
            <p className="text-sm text-slate-600 dark:text-slate-400 py-8 text-center">
              Select a skill from the registry or generate one from a blueprint to inspect, test, approve, and run it in the sandbox.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {selected.name} <span className="font-mono text-xs text-slate-500 dark:text-slate-400">v{selected.version}</span>
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{selected.description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleRunTests()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500 whitespace-nowrap"
                  >
                    <TestTube2 className="w-3.5 h-3.5" />
                    <span>Save &amp; Test</span>
                  </button>
                  {selected.previousVersions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleRollback()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-500 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Rollback</span>
                    </button>
                  )}
                  {selected.status !== 'MASTERED' && (
                    <button
                      type="button"
                      onClick={() => void handleApprove()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Creator Approve (Master)</span>
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="skill-code-editor" className="block text-xs font-mono text-slate-600 dark:text-slate-400 mb-1.5">
                  Sandboxed Implementation (Pure JS — function execute(input))
                </label>
                <textarea
                  id="skill-code-editor"
                  rows={10}
                  value={codeDraft}
                  onChange={(e) => setCodeDraft(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-800 rounded-md p-3 text-xs font-mono text-slate-800 dark:text-slate-200 leading-relaxed"
                />
              </div>

              {/* Evaluation Test Results */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-mono text-slate-600 dark:text-slate-400">
                  Automated Test Suite: {selected.evaluationResults.passed}/{selected.evaluationResults.total} passed (
                  {selected.evaluationResults.accuracy}%)
                </p>
                <ul className="space-y-1.5 text-xs">
                  {selected.evaluationResults.details.map((d, i) => (
                    <li
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17]"
                    >
                      <span className={d.passed ? 'text-emerald-700 dark:text-emerald-400 font-mono' : 'text-rose-700 dark:text-rose-400 font-mono'}>
                        {d.passed ? 'PASS' : 'FAIL'} · {d.name}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">{d.durationMs} ms</span>
                      {d.error && <span className="w-full text-rose-700 dark:text-rose-300 font-mono">{d.error}</span>}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Live Sandbox Execution */}
              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <label htmlFor="skill-exec-input" className="text-xs font-mono text-slate-600 dark:text-slate-400">
                    Run Approved Skill in Sandbox (JSON Input)
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleExecute()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Execute Skill</span>
                  </button>
                </div>
                <textarea
                  id="skill-exec-input"
                  rows={3}
                  value={execInput}
                  onChange={(e) => setExecInput(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-800 rounded-md p-2.5 text-xs font-mono text-slate-800 dark:text-slate-200"
                />
                {execResult && (
                  <pre className="p-3 rounded-md bg-slate-50 dark:bg-[#090C12] border border-slate-200 dark:border-slate-800 text-xs font-mono text-sky-800 dark:text-sky-300 overflow-x-auto">
                    {execResult}
                  </pre>
                )}
              </div>

              <p className="text-xs text-slate-500">Known limitations: {selected.knownLimitations}</p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
