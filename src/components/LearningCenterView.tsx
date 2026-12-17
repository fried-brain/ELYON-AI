import React, { useEffect, useState } from 'react';
import { api } from '../api';
import type { CuriosityQuestion, SchedulerState, SystemSnapshot, VocabularyEntry } from '../core/types';
import { Pause, Play, Plus, Search, Square } from 'lucide-react';
import { ActiveLearningQueuePanel } from './ActiveLearningQueuePanel';

interface LearningCenterViewProps {
  snapshot: SystemSnapshot;
  onDataChanged: () => void;
}

export function LearningCenterView({ snapshot, onDataChanged }: LearningCenterViewProps) {
  const [questions, setQuestions] = useState<CuriosityQuestion[]>([]);
  const [vocabulary, setVocabulary] = useState<VocabularyEntry[]>([]);
  const [vocabQuery, setVocabQuery] = useState('');
  const [scheduler, setScheduler] = useState<SchedulerState>(snapshot.scheduler);
  const [budget, setBudget] = useState(snapshot.scheduler.learningBudget);
  const [maxDepth, setMaxDepth] = useState(snapshot.scheduler.maxResearchDepth);
  const [maxDuration, setMaxDuration] = useState(snapshot.scheduler.maxTaskDurationSec);

  // Local text / observation ingestion state
  const [ingestConcept, setIngestConcept] = useState('');
  const [ingestInfo, setIngestInfo] = useState('');
  const [ingestSource, setIngestSource] = useState('Local Reading Note');

  // New curiosity question state
  const [newQuestion, setNewQuestion] = useState('');
  const [newTopic, setNewTopic] = useState('');

  // New vocabulary state (English / Hindi)
  const [newWord, setNewWord] = useState('');
  const [newLang, setNewLang] = useState<'en' | 'hi' | 'other'>('en');
  const [newMeaning, setNewMeaning] = useState('');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [cRes, vRes] = await Promise.all([api.getCuriosity(), api.getVocabulary(vocabQuery)]);
      setQuestions(cRes.questions);
      setVocabulary(vRes.vocabulary);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    setScheduler(snapshot.scheduler);
  }, [snapshot.scheduler]);

  useEffect(() => {
    void loadData();
  }, [vocabQuery]);

  const handleActiveLearningChanged = () => {
    void loadData();
    onDataChanged();
  };

  const handleScheduler = async (action: 'START' | 'PAUSE' | 'RESUME' | 'STOP') => {
    setError(null);
    setFeedback(null);
    try {
      const res = await api.controlScheduler(action, {
        learningBudget: budget,
        maxResearchDepth: maxDepth,
        maxTaskDurationSec: maxDuration,
      });
      setScheduler(res.scheduler);
      setFeedback(`Autonomous scheduler transitioned to ${res.scheduler.status}.`);
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleInvestigateQuestion = async (q: CuriosityQuestion) => {
    setBusyId(q.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.runResearch({ topic: q.topic });
      setFeedback(
        res.recordsCreated.length > 0
          ? `Investigated "${q.topic}": acquired ${res.recordsCreated[0].concept} (${res.recordsCreated[0].epistemicStatus}), +${res.vocabularyLearned} vocabulary terms.`
          : `Investigated "${q.topic}": ${res.limitationNote ?? 'no extractable source.'}`
      );
      await loadData();
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ingestConcept.trim() || !ingestInfo.trim()) return;
    setError(null);
    setFeedback(null);
    try {
      const res = await api.ingestKnowledge({
        concept: ingestConcept,
        information: ingestInfo,
        sourceLabel: ingestSource,
        fromCreator: true,
      });
      setIngestConcept('');
      setIngestInfo('');
      setFeedback(`Ingested "${res.record.concept}" (+${res.edgesAdded} graph edges, updated vocabulary).`);
      await loadData();
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestion.trim() || !newTopic.trim()) return;
    try {
      await api.addCuriosity({ question: newQuestion, topic: newTopic });
      setNewQuestion('');
      setNewTopic('');
      setFeedback('Added curiosity question and queued topic for research.');
      await loadData();
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAddVocab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWord.trim() || !newMeaning.trim()) return;
    try {
      await api.addVocabulary({ word: newWord, language: newLang, meaning: newMeaning });
      setNewWord('');
      setNewMeaning('');
      setFeedback('Saved vocabulary term.');
      await loadData();
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-8">
      {(feedback || error) && (
        <div
          className={`p-3.5 rounded-md border text-sm ${
            error
              ? 'border-rose-300 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300'
              : 'border-sky-200 dark:border-sky-800/80 bg-sky-50 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200'
          }`}
        >
          {error ?? feedback}
        </div>
      )}

      {/* Autonomous Daily Learning Scheduler */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Autonomous Learning Scheduler
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Operates strictly within Creator-configured cycle budgets while the server is running. Never spawns uncontrolled background daemons.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleScheduler('START')}
              disabled={scheduler.status === 'RUNNING'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 disabled:opacity-40 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start Learning</span>
            </button>
            <button
              type="button"
              onClick={() => void handleScheduler(scheduler.status === 'PAUSED' ? 'RESUME' : 'PAUSE')}
              disabled={scheduler.status !== 'RUNNING' && scheduler.status !== 'PAUSED'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-500 disabled:opacity-40 whitespace-nowrap"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>{scheduler.status === 'PAUSED' ? 'Resume' : 'Pause'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleScheduler('STOP')}
              disabled={scheduler.status === 'IDLE' || scheduler.status === 'STOPPED'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40 whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Stop</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-400">Status</p>
            <p className="mt-1 font-mono text-base font-semibold text-sky-700 dark:text-sky-400">{scheduler.status}</p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              Cycles: {scheduler.cyclesCompleted}/{scheduler.learningBudget}
            </p>
          </div>
          <div>
            <label htmlFor="budget-input" className="block text-xs text-slate-600 dark:text-slate-400">
              Learning Budget (cycles)
            </label>
            <input
              id="budget-input"
              type="number"
              min={1}
              max={20}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="mt-1 w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1.5 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="depth-input" className="block text-xs text-slate-600 dark:text-slate-400">
              Max Research Depth
            </label>
            <input
              id="depth-input"
              type="number"
              min={1}
              max={5}
              value={maxDepth}
              onChange={(e) => setMaxDepth(Number(e.target.value))}
              className="mt-1 w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1.5 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="duration-input" className="block text-xs text-slate-600 dark:text-slate-400">
              Max Task Duration (sec)
            </label>
            <input
              id="duration-input"
              type="number"
              min={15}
              max={120}
              value={maxDuration}
              onChange={(e) => setMaxDuration(Number(e.target.value))}
              className="mt-1 w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-1.5 text-sm font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </section>

      {/* Active Learning Uncertainty Prioritization Queue */}
      <ActiveLearningQueuePanel onDataChanged={handleActiveLearningChanged} compact />

      {/* Two-column: Curiosity Queue & Local Observational Learning */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Autonomous Curiosity Questions */}
        <section className="lg:col-span-7 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Curiosity &amp; Active Learning Queue
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Questions ELYON generated from knowledge gaps. Clicking Investigate triggers live zero-API-key public research.
            </p>
          </div>

          <form onSubmit={handleAddQuestion} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Topic (e.g. DNA)"
              aria-label="New curiosity topic"
              className="sm:col-span-4 bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
            />
            <input
              type="text"
              value={newQuestion}
              onChange={(e) => setNewQuestion(e.target.value)}
              placeholder="Question (e.g. How does DNA store information?)"
              aria-label="New curiosity question"
              className="sm:col-span-6 bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
            />
            <button
              type="submit"
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-sky-500 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </form>

          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {questions.map((q) => (
              <div key={q.id} className="py-3.5 space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{q.question}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Topic: <span className="text-slate-800 dark:text-slate-200">{q.topic}</span> · Priority{' '}
                      <span className="font-mono tabular-nums">{q.priority}</span> ·{' '}
                      <span className={q.status === 'ANSWERED' ? 'text-emerald-700 dark:text-emerald-400 font-mono' : 'text-sky-700 dark:text-sky-400 font-mono'}>
                        {q.status}
                      </span>
                    </p>
                  </div>
                  {q.status === 'QUEUED' && (
                    <button
                      type="button"
                      onClick={() => void handleInvestigateQuestion(q)}
                      disabled={busyId === q.id}
                      className="px-3 py-1.5 text-xs font-medium rounded-md bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-transparent hover:bg-sky-100 dark:hover:bg-sky-500/25 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {busyId === q.id ? 'Researching...' : 'Investigate'}
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-500">Why it matters: {q.whyItMatters}</p>
                {q.resultSummary && (
                  <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#0B0F17] border border-slate-200 dark:border-slate-800 rounded p-2.5">
                    Finding: {q.resultSummary}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Direct Observational Learning / Document Ingestion */}
        <section className="lg:col-span-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Observational Text Ingestion
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Provide articles, notes, or structured descriptions. ELYON tokenizes vocabulary, extracts semantic triples, and stores them as LEARNED.
            </p>
          </div>

          <form onSubmit={handleIngest} className="space-y-3">
            <div>
              <label htmlFor="ingest-concept" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Primary Concept
              </label>
              <input
                id="ingest-concept"
                type="text"
                value={ingestConcept}
                onChange={(e) => setIngestConcept(e.target.value)}
                placeholder="e.g. Photosynthesis"
                className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
              />
            </div>
            <div>
              <label htmlFor="ingest-source" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Source Attribution
              </label>
              <input
                id="ingest-source"
                type="text"
                value={ingestSource}
                onChange={(e) => setIngestSource(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="ingest-body" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Observation / Passage
              </label>
              <textarea
                id="ingest-body"
                rows={4}
                value={ingestInfo}
                onChange={(e) => setIngestInfo(e.target.value)}
                placeholder="Write factual prose so ELYON can extract relations (e.g. Photosynthesis is a biological process that converts sunlight into chemical energy...)."
                className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 px-4 text-sm font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 transition-colors"
            >
              Ingest &amp; Extract Knowledge
            </button>
          </form>
        </section>
      </div>

      {/* Language Development & Multilingual Vocabulary Database */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Language Development &amp; Vocabulary Database ({vocabulary.length})
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Word → Meaning → Context → Examples → Sources → Confidence. Supports English and Hindi (Devanagari).
            </p>
          </div>
          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={vocabQuery}
              onChange={(e) => setVocabQuery(e.target.value)}
              placeholder="Filter vocabulary..."
              aria-label="Filter vocabulary"
              className="w-full bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
            />
          </div>
        </div>

        <form onSubmit={handleAddVocab} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          <input
            type="text"
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            placeholder="Word (e.g. ज्ञान or entropy)"
            aria-label="New vocabulary word"
            className="sm:col-span-3 bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
          />
          <select
            value={newLang}
            onChange={(e) => setNewLang(e.target.value as 'en' | 'hi' | 'other')}
            aria-label="Word language"
            className="sm:col-span-2 bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value="en">English</option>
            <option value="hi">Hindi (हिन्दी)</option>
            <option value="other">Other</option>
          </select>
          <input
            type="text"
            value={newMeaning}
            onChange={(e) => setNewMeaning(e.target.value)}
            placeholder="Meaning & usage context"
            aria-label="Word meaning"
            className="sm:col-span-5 bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
          />
          <button
            type="submit"
            className="sm:col-span-2 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-sky-500 whitespace-nowrap"
          >
            Add Term
          </button>
        </form>

        {vocabulary.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400 py-4">
            Vocabulary database is empty at Stage 0 (Birth). Run a learning cycle, research a topic, or ingest text to begin acquiring terms.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-mono">
                <tr>
                  <th className="py-2 pr-4">Word</th>
                  <th className="py-2 pr-4">Lang</th>
                  <th className="py-2 pr-4">Meaning &amp; Context</th>
                  <th className="py-2 pr-4 text-right">Freq</th>
                  <th className="py-2 text-right">Confidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/60">
                {vocabulary.slice(0, 40).map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 pr-4 font-mono text-slate-900 dark:text-slate-100 font-medium">{v.word}</td>
                    <td className="py-2.5 pr-4 font-mono text-slate-600 dark:text-slate-400 uppercase">{v.language}</td>
                    <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-300">
                      <div>{v.meaning}</div>
                      {v.examples[0] && <div className="text-slate-500 mt-0.5 line-clamp-1">&quot;{v.examples[0]}&quot;</div>}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {v.frequency}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-sky-700 dark:text-sky-400">
                      {Math.round(v.confidence * 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
