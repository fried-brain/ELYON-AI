import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  Cpu,
  Database,
  Eye,
  FlaskConical,
  GitBranch,
  Globe,
  History,
  LayoutDashboard,
  Menu,
  MessageCircle,
  MessageSquare,
  Moon,
  Network,
  Play,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Users,
  X,
} from 'lucide-react';
import type { SystemSnapshot } from '../core/types';

export type LabViewId =
  | 'dashboard'
  | 'chat'
  | 'consciousness'
  | 'learning'
  | 'graph'
  | 'memory'
  | 'research'
  | 'visual'
  | 'skills'
  | 'agents'
  | 'improvement'
  | 'experiments'
  | 'evaluation'
  | 'history'
  | 'settings';

interface NavGroup {
  heading: string;
  items: { id: LabViewId; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'Overview',
    items: [
      { id: 'dashboard', label: 'Laboratory Dashboard', icon: LayoutDashboard },
      { id: 'chat', label: 'Chat with ELYON', icon: MessageCircle },
      { id: 'consciousness', label: 'Consciousness Interface', icon: MessageSquare },
    ],
  },
  {
    heading: 'Cognition & Knowledge',
    items: [
      { id: 'learning', label: 'Learning Center', icon: BookOpen },
      { id: 'graph', label: 'Knowledge Graph', icon: Network },
      { id: 'memory', label: 'Memory Explorer', icon: Database },
      { id: 'research', label: 'Internet Research', icon: Globe },
      { id: 'visual', label: 'Visual Learning', icon: Eye },
    ],
  },
  {
    heading: 'Autonomy & Science',
    items: [
      { id: 'skills', label: 'Skill Laboratory', icon: Cpu },
      { id: 'agents', label: 'Agent Laboratory', icon: Users },
      { id: 'improvement', label: 'Self-Improvement', icon: GitBranch },
      { id: 'experiments', label: 'Experiments', icon: FlaskConical },
      { id: 'evaluation', label: 'Evaluation Center', icon: Target },
    ],
  },
  {
    heading: 'Governance',
    items: [
      { id: 'history', label: 'Development History', icon: History },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

const VIEW_LABELS: Record<LabViewId, string> = NAV_GROUPS.flatMap((g) => g.items).reduce(
  (acc, item) => ({ ...acc, [item.id]: item.label }),
  {} as Record<LabViewId, string>
);

interface LayoutProps {
  activeView: LabViewId;
  onSelectView: (view: LabViewId) => void;
  snapshot: SystemSnapshot | null;
  runningCycle: boolean;
  onRunCycle: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  children: React.ReactNode;
}

export function Layout({
  activeView,
  onSelectView,
  snapshot,
  runningCycle,
  onRunCycle,
  theme,
  onToggleTheme,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (id: LabViewId) => {
    onSelectView(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090C12] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0C1018]">
        <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/90">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 hover:text-sky-600 dark:hover:text-sky-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded"
          >
            ELYON
          </button>
          <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {snapshot ? snapshot.currentStage.code : 'STAGE 0'}
          </span>
        </div>

        <nav aria-label="Laboratory Navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading}>
              <p className="px-2.5 mb-1.5 text-xs font-medium text-slate-500">{group.heading}</p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleNav(item.id)}
                        aria-current={active ? 'page' : undefined}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-sm rounded-md transition-colors text-left whitespace-nowrap ${
                          active
                            ? 'bg-sky-50 dark:bg-sky-500/12 text-sky-700 dark:text-sky-300 font-medium'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-sky-600 dark:text-sky-400' : 'text-slate-500'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800/90 text-xs text-slate-600 dark:text-slate-400 space-y-1">
          <div className="flex items-center justify-between">
            <span>Creator</span>
            <span className="text-slate-900 dark:text-slate-200 font-medium">
              {snapshot?.identity.creator ?? 'Aman Verma'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>External API Keys</span>
            <span className="font-mono text-emerald-700 dark:text-emerald-400">0 (Local)</span>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 dark:bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-[#0C1018] border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
                ELYON
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Mobile Laboratory Navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {NAV_GROUPS.map((group) => (
                <div key={group.heading}>
                  <p className="px-2.5 mb-1.5 text-xs font-medium text-slate-500">{group.heading}</p>
                  <ul className="space-y-1">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeView === item.id;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleNav(item.id)}
                            aria-current={active ? 'page' : undefined}
                            className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-md transition-colors text-left ${
                              active
                                ? 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{item.label}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-4 lg:px-8 border-b border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#090C12] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-base lg:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
              {VIEW_LABELS[activeView]}
            </h1>
          </div>

          <div className="hidden md:flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
            <span>
              {snapshot ? `${snapshot.currentStage.code} · ${snapshot.currentStage.name}` : 'Initializing'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{snapshot ? `${snapshot.metrics.totalKnowledgeRecords} records` : '—'}</span>
            <span aria-hidden="true">·</span>
            <span>
              Scheduler:{' '}
              <span
                className={
                  snapshot?.scheduler.status === 'RUNNING'
                    ? 'text-sky-700 dark:text-sky-400'
                    : 'text-slate-800 dark:text-slate-300'
                }
              >
                {snapshot?.scheduler.status ?? 'IDLE'}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0F141E] text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-sky-700" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onRunCycle}
              disabled={runningCycle}
              className="inline-flex items-center gap-2 px-3 sm:px-3.5 py-2 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <Play className="w-3.5 h-3.5" />
              <span className="sm:hidden">{runningCycle ? 'Running...' : 'Run Cycle'}</span>
              <span className="hidden sm:inline">{runningCycle ? 'Learning Cycle Running...' : 'Run Learning Cycle'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-6 lg:px-8 lg:py-7">
          <div className="max-w-[1280px] mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}

// Keep unused icon imports clean if needed
void Activity;
void SlidersHorizontal;
void Sparkles;
