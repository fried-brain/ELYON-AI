import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import type { ChatMessage, ChatSession, SystemSnapshot } from './core/types';
import { Layout, type LabViewId } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { ChatView } from './components/ChatView';
import { QuickChatDrawer } from './components/QuickChatDrawer';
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
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('elyon_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [activeView, setActiveView] = useState<LabViewId>('dashboard');
  const [snapshot, setSnapshot] = useState<SystemSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningCycle, setRunningCycle] = useState(false);
  const [cycleNotice, setCycleNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('elyon_theme', theme);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [theme]);

  // Shared multi-thread Chat state (synchronized across ChatView and QuickChatDrawer)
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [quickChatOpen, setQuickChatOpen] = useState(false);

  const activeSession = useMemo(
    () => chatSessions.find((s) => s.id === activeSessionId) ?? chatSessions[0] ?? null,
    [chatSessions, activeSessionId]
  );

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

  const loadSessions = useCallback(async (preferredSessionId?: string | null) => {
    try {
      const { sessions } = await api.listChatSessions();
      setChatSessions(sessions);
      setActiveSessionId((prev) => {
        const candidate = preferredSessionId ?? prev;
        if (candidate && sessions.some((s) => s.id === candidate)) return candidate;
        return sessions[0]?.id ?? null;
      });
    } catch (err) {
      setChatError((err as Error).message);
    }
  }, []);

  const loadSessionMessages = useCallback(async (sessionId: string) => {
    setLoadingMessages(true);
    setChatError(null);
    try {
      const data = await api.getChatSessionMessages(sessionId);
      setChatMessages(data.messages);
      setChatSessions((prev) => prev.map((s) => (s.id === data.session.id ? data.session : s)));
    } catch (err) {
      setChatError((err as Error).message);
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    void refreshSnapshot();
    void loadSessions();
  }, [refreshSnapshot, loadSessions]);

  useEffect(() => {
    if (!activeSessionId) return;
    void loadSessionMessages(activeSessionId);
  }, [activeSessionId, loadSessionMessages]);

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

  const handleCreateSession = async () => {
    setChatError(null);
    try {
      const { session } = await api.createChatSession({ title: 'New Chat', autoResearch: true });
      setChatSessions((prev) => [session, ...prev]);
      setActiveSessionId(session.id);
      setChatMessages([]);
    } catch (err) {
      setChatError((err as Error).message);
    }
  };

  const handleRenameSession = async (id: string, title: string) => {
    setChatError(null);
    try {
      const { session } = await api.updateChatSession(id, { title });
      setChatSessions((prev) => prev.map((s) => (s.id === session.id ? session : s)));
    } catch (err) {
      setChatError((err as Error).message);
    }
  };

  const handleDeleteSession = async (id: string) => {
    setChatError(null);
    try {
      const { sessions } = await api.deleteChatSession(id);
      setChatSessions(sessions);
      if (activeSessionId === id) {
        setActiveSessionId(sessions[0]?.id ?? null);
      }
    } catch (err) {
      setChatError((err as Error).message);
    }
  };

  const handleToggleAutoResearch = async (sessionId: string, nextValue: boolean) => {
    setChatError(null);
    try {
      const { session } = await api.updateChatSession(sessionId, { autoResearch: nextValue });
      setChatSessions((prev) => prev.map((s) => (s.id === session.id ? session : s)));
    } catch (err) {
      setChatError((err as Error).message);
    }
  };

  const handleSendChatMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || sendingChat) return;
    setSendingChat(true);
    setChatError(null);
    try {
      let targetSession = activeSession;
      if (!targetSession) {
        const created = await api.createChatSession({ title: 'New Chat', autoResearch: true });
        targetSession = created.session;
        setChatSessions((prev) => [created.session, ...prev]);
        setActiveSessionId(created.session.id);
      }
      const res = await api.sendChatSessionMessage(targetSession.id, clean, targetSession.autoResearch);
      setChatMessages((prev) => [...prev, res.userMessage, res.reply]);
      setChatSessions((prev) => {
        const rest = prev.filter((s) => s.id !== res.session.id);
        return [res.session, ...rest];
      });
      await refreshSnapshot();
    } catch (err) {
      setChatError((err as Error).message);
    } finally {
      setSendingChat(false);
    }
  };

  const handleDataChanged = () => {
    void refreshSnapshot();
    void loadSessions();
  };

  return (
    <>
      <Layout
        activeView={activeView}
        onSelectView={(v) => {
          setActiveView(v);
          setCycleNotice(null);
          if (v === 'chat') setQuickChatOpen(false);
        }}
        snapshot={snapshot}
        runningCycle={runningCycle}
        onRunCycle={() => void handleRunCycle()}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      >
        {cycleNotice && (
          <div className="mb-5 p-3.5 rounded-md border border-sky-200 dark:border-sky-800/80 bg-sky-50 dark:bg-sky-950/30 text-xs text-sky-900 dark:text-sky-200 flex items-center justify-between gap-4">
            <span>{cycleNotice}</span>
            <button
              type="button"
              onClick={() => setCycleNotice(null)}
              className="text-sky-700 dark:text-sky-400 hover:text-sky-900 dark:hover:text-sky-200 font-mono shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div className="mb-5 p-3.5 rounded-md border border-rose-300 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-300">
            {error}
          </div>
        )}

        {loading || !snapshot ? (
          <div className="py-16 text-center text-sm text-slate-600 dark:text-slate-400">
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
            {activeView === 'chat' && (
              <ChatView
                sessions={chatSessions}
                activeSession={activeSession}
                messages={chatMessages}
                loadingMessages={loadingMessages}
                sending={sendingChat}
                error={chatError}
                onSelectSession={(id) => setActiveSessionId(id)}
                onCreateSession={() => void handleCreateSession()}
                onRenameSession={(id, title) => void handleRenameSession(id, title)}
                onDeleteSession={(id) => void handleDeleteSession(id)}
                onToggleAutoResearch={(id, nextVal) => void handleToggleAutoResearch(id, nextVal)}
                onSendMessage={handleSendChatMessage}
              />
            )}
            {activeView === 'consciousness' && <ConsciousnessView onDataChanged={handleDataChanged} />}
            {activeView === 'learning' && (
              <LearningCenterView snapshot={snapshot} onDataChanged={handleDataChanged} />
            )}
            {activeView === 'graph' && <KnowledgeGraphView />}
            {activeView === 'memory' && <MemoryExplorerView onDataChanged={handleDataChanged} />}
            {activeView === 'research' && <InternetResearchView onDataChanged={handleDataChanged} />}
            {activeView === 'visual' && <VisualLearningView onDataChanged={handleDataChanged} />}
            {activeView === 'skills' && <SkillLaboratoryView onDataChanged={handleDataChanged} />}
            {activeView === 'agents' && <AgentLaboratoryView onDataChanged={handleDataChanged} />}
            {activeView === 'improvement' && <SelfImprovementView onDataChanged={handleDataChanged} />}
            {activeView === 'experiments' && <ExperimentsView onDataChanged={handleDataChanged} />}
            {activeView === 'evaluation' && <EvaluationCenterView onDataChanged={handleDataChanged} />}
            {activeView === 'history' && <HistoryView />}
            {activeView === 'settings' && (
              <SettingsView snapshot={snapshot} onDataChanged={handleDataChanged} />
            )}
          </>
        )}
      </Layout>

      <QuickChatDrawer
        open={quickChatOpen}
        onOpenChange={setQuickChatOpen}
        hidden={activeView === 'chat'}
        sessions={chatSessions}
        activeSession={activeSession}
        messages={chatMessages}
        loadingMessages={loadingMessages}
        sending={sendingChat}
        error={chatError}
        onSelectSession={(id) => setActiveSessionId(id)}
        onCreateSession={() => void handleCreateSession()}
        onToggleAutoResearch={(id, nextVal) => void handleToggleAutoResearch(id, nextVal)}
        onSendMessage={handleSendChatMessage}
        onExpandToFullChat={() => {
          setQuickChatOpen(false);
          setActiveView('chat');
        }}
      />
    </>
  );
}
