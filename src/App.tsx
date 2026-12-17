import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import type { SystemSnapshot } from './core/types';
import { Layout, type LabViewId } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { ConsciousnessView } from './components/ConsciousnessView';
import { LearningCenterView } from './components/LearningCenterView';
import { KnowledgeGraphView } from './components/KnowledgeGraphView';
import { MemoryExplorerView } from './components/MemoryExplorerView';
import { InternetResearchView } from './components/InternetResearchView';
import { VisualLearningView } from './components/VisualLearningView';
import { SkillLaboratoryView } from './components/SkillLaboratoryView';
import { AgentLaboratoryView } from './components/AgentLaboratoryView';
import { SelfImprovementView } from './components/SelfImprovementView';
import { ExperimentsView } from './components/ExperimentsView';
import { EvaluationCenterView } from './components/EvaluationCenterView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';

export default function App() {
  const [activeView, setActiveView] = useState<LabViewId>('dashboard');
  const [snapshot, setSnapshot] = useState<SystemSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningCycle, setRunningCycle] = useState(false);
  const [cycleNotice, setCycleNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshSnapshot = useCallback(async () => {
    try {
      const data = await api.getSnapshot();
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSnapshot();
  }, [refreshSnapshot]);

  // Poll gently only while autonomous scheduler is actively running
  useEffect(() => {
    if (snapshot?.scheduler.status !== 'RUNNING') return;
    const timer = setInterval(() => {
      void refreshSnapshot();
    }, 3000);
    return () => clearInterval(timer);
  }, [snapshot?.scheduler.status, refreshSnapshot]);

  const handleRunCycle = async () => {
    if (runningCycle) return;
    setRunningCycle(true);
    setCycleNotice(null);
    setError(null);
    try {
      const res = await api.runLearningCycle();
      setCycleNotice(`Learning cycle completed on "${res.topic}": ${res.summary}`);
      await refreshSnapshot();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRunningCycle(false);
    }
  };

  return (
    <Layout
      activeView={activeView}
      onSelectView={(v) => {
        setActiveView(v);
        setCycleNotice(null);
      }}
      snapshot={snapshot}
      runningCycle={runningCycle}
      onRunCycle={() => void handleRunCycle()}
    >
      {cycleNotice && (
        <div className="mb-5 p-3.5 rounded-md border border-sky-800/80 bg-sky-950/30 text-xs text-sky-200 flex items-center justify-between gap-4">
          <span>{cycleNotice}</span>
          <button
            type="button"
            onClick={() => setCycleNotice(null)}
            className="text-sky-400 hover:text-sky-200 font-mono shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="mb-5 p-3.5 rounded-md border border-rose-800/80 bg-rose-950/30 text-xs text-rose-300">
          {error}
        </div>
      )}

      {loading || !snapshot ? (
        <div className="py-16 text-center text-sm text-slate-400">
          Initializing ELYON persistent SQLite laboratory...
        </div>
      ) : (
        <>
          {activeView === 'dashboard' && (
            <DashboardView
              snapshot={snapshot}
              onNavigate={setActiveView}
              onRunCycle={() => void handleRunCycle()}
              runningCycle={runningCycle}
            />
          )}
          {activeView === 'consciousness' && <ConsciousnessView onDataChanged={() => void refreshSnapshot()} />}
          {activeView === 'learning' && (
            <LearningCenterView snapshot={snapshot} onDataChanged={() => void refreshSnapshot()} />
          )}
          {activeView === 'graph' && <KnowledgeGraphView />}
          {activeView === 'memory' && <MemoryExplorerView onDataChanged={() => void refreshSnapshot()} />}
          {activeView === 'research' && <InternetResearchView onDataChanged={() => void refreshSnapshot()} />}
          {activeView === 'visual' && <VisualLearningView onDataChanged={() => void refreshSnapshot()} />}
          {activeView === 'skills' && <SkillLaboratoryView onDataChanged={() => void refreshSnapshot()} />}
          {activeView === 'agents' && <AgentLaboratoryView onDataChanged={() => void refreshSnapshot()} />}
          {activeView === 'improvement' && <SelfImprovementView onDataChanged={() => void refreshSnapshot()} />}
          {activeView === 'experiments' && <ExperimentsView onDataChanged={() => void refreshSnapshot()} />}
          {activeView === 'evaluation' && <EvaluationCenterView onDataChanged={() => void refreshSnapshot()} />}
          {activeView === 'history' && <HistoryView />}
          {activeView === 'settings' && (
            <SettingsView snapshot={snapshot} onDataChanged={() => void refreshSnapshot()} />
          )}
        </>
      )}
    </Layout>
  );
}
