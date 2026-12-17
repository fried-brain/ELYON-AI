import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, ExternalLink, Loader2 } from 'lucide-react';
import type { ChatMessage } from '../core/types';
import { cleanReplyProse } from '../core/chatRouter';
import { EpistemicLabel } from './EpistemicLabel';

export interface StarterPrompt {
  label: string;
  description: string;
  prompt: string;
}

export const DEFAULT_STARTER_PROMPTS: StarterPrompt[] = [
  {
    label: 'Greet ELYON',
    description: 'Check live developmental stage and memory state',
    prompt: 'Hello ELYON!',
  },
  {
    label: 'Ask & Auto-Research',
    description: 'Query an unfamiliar concept using free public sources',
    prompt: 'What is photosynthesis?',
  },
  {
    label: 'Inspect Stage Milestones',
    description: 'Run the /stage slash command for exact progress',
    prompt: '/stage',
  },
  {
    label: 'Teach a Concept',
    description: 'Store a concept directly into SQLite memory & Knowledge Graph',
    prompt: '/teach Entropy = Measure of disorder or uncertainty in a physical or information system.',
  },
];

interface ChatMessageListProps {
  messages: ChatMessage[];
  loading: boolean;
  sending: boolean;
  autoResearch: boolean;
  onSendPrompt: (prompt: string) => void;
  onFillInput: (text: string) => void;
  compact?: boolean;
}

export function ChatMessageList({
  messages,
  loading,
  sending,
  autoResearch,
  onSendPrompt,
  onFillInput,
  compact = false,
}: ChatMessageListProps) {
  const [expandedTrace, setExpandedTrace] = useState<Record<string, boolean>>({});
  const bottomRef = useRef<HTMLDivElement>(null);
  const didInitialScrollRef = useRef(false);

  useEffect(() => {
    if (loading) return;
    bottomRef.current?.scrollIntoView({
      behavior: didInitialScrollRef.current ? 'smooth' : 'auto',
    });
    didInitialScrollRef.current = true;
  }, [messages.length, sending, loading]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 text-sm text-slate-600 dark:text-slate-400">
        Loading thread history from SQLite...
      </div>
    );
  }

  return (
    <div className={`flex-1 overflow-y-auto ${compact ? 'p-3.5 space-y-3.5' : 'p-5 space-y-4'}`}>
      {messages.length === 0 ? (
        <div className={`max-w-xl mx-auto ${compact ? 'py-4 space-y-3' : 'py-10 space-y-5'}`}>
          <div className="space-y-1.5">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Start a conversation with ELYON
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Ask natural questions, follow up across turns, or type{' '}
              <span className="font-mono text-sky-700 dark:text-sky-400">/</span> for slash commands. With Auto-Research On, unfamiliar topics are researched live from public sources and stored in SQLite.
            </p>
          </div>
          <div className={`grid gap-2.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
            {DEFAULT_STARTER_PROMPTS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onSendPrompt(item.prompt)}
                className="text-left p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] hover:border-slate-400 dark:hover:border-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <span className="font-display text-xs font-semibold text-slate-900 dark:text-slate-100 block">
                  {item.label}
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400 block mt-0.5">{item.description}</span>
                <span className="font-mono text-[11px] text-sky-700 dark:text-sky-400 block mt-1.5 truncate">
                  {item.prompt}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        messages.map((msg) => {
          const isCreator = msg.role === 'creator';
          const traceOpen = Boolean(expandedTrace[msg.id]);
          const displayContent = isCreator ? msg.content : cleanReplyProse(msg.content) || msg.content;

          return (
            <article
              key={msg.id}
              className={`rounded-lg border ${compact ? 'p-3' : 'p-4'} ${
                isCreator
                  ? `bg-sky-50 dark:bg-[#131B2B] border-sky-200 dark:border-slate-700/80 ${compact ? 'ml-6' : 'ml-4 sm:ml-14'}`
                  : `bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800 ${compact ? 'mr-4' : 'mr-2 sm:mr-10'}`
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-800/70">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-display text-xs font-semibold text-slate-900 dark:text-slate-200">
                    {isCreator ? 'Aman Verma' : 'ELYON'}
                  </span>
                  <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  {msg.commandUsed && (
                    <>
                      <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">·</span>
                      <span className="font-mono text-[11px] text-sky-700 dark:text-sky-400">{msg.commandUsed}</span>
                    </>
                  )}
                </div>
                {!isCreator && <EpistemicLabel status={msg.epistemicStatus} confidence={msg.confidence} />}
              </div>

              <p className="mt-2.5 text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed break-words">
                {displayContent}
              </p>

              {/* Grounded Sources */}
              {!isCreator && msg.sources.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800/60 space-y-1">
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Sources</p>
                  <ul className="space-y-1">
                    {msg.sources.slice(0, compact ? 3 : 5).map((src, i) => (
                      <li key={i} className="text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2">
                        <span className="truncate">{src.title}</span>
                        {src.url && (src.url.startsWith('https://') || src.url.startsWith('http://')) && (
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400 hover:text-sky-600 dark:hover:text-sky-300 shrink-0 text-xs"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Expandable Provenance & Reasoning Trace */}
              {!isCreator && msg.reasoningTrace.length > 0 && (
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={() => setExpandedTrace((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))}
                    aria-expanded={traceOpen}
                    className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  >
                    {traceOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    <span>How ELYON derived this ({msg.reasoningTrace.length} steps)</span>
                  </button>
                  {traceOpen && (
                    <ol className="mt-2 pl-4 list-decimal space-y-1 text-xs font-mono text-slate-600 dark:text-slate-400">
                      {msg.reasoningTrace.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  )}
                </div>
              )}

              {/* Suggested Next Actions */}
              {!isCreator && msg.suggestedDirections.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800/60 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="text-xs text-slate-500">Next:</span>
                  {msg.suggestedDirections.slice(0, compact ? 3 : 4).map((dir, i) => {
                    const isTemplate = dir.includes('<') || dir.includes('...');
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          if (isTemplate) {
                            onFillInput(dir.replace(/<[^>]+>/g, ''));
                          } else {
                            onSendPrompt(dir);
                          }
                        }}
                        className="text-xs text-sky-700 dark:text-sky-400 hover:text-sky-600 dark:hover:text-sky-300 underline underline-offset-2 text-left"
                      >
                        {dir}
                      </button>
                    );
                  })}
                </div>
              )}
            </article>
          );
        })
      )}

      {sending && (
        <div
          role="status"
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] px-4 py-3 text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2.5 mr-4 sm:mr-10"
        >
          <Loader2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 animate-spin shrink-0" />
          <span>
            {autoResearch
              ? 'ELYON is checking SQLite memory and public sources...'
              : 'ELYON is searching local SQLite memory...'}
          </span>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
