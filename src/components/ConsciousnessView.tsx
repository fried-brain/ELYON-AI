import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { ChatMessage } from '../core/types';
import { cleanReplyProse } from '../core/chatRouter';
import { EpistemicLabel } from './EpistemicLabel';
import { ChevronDown, ChevronRight, ExternalLink, Send } from 'lucide-react';

interface ConsciousnessViewProps {
  onDataChanged: () => void;
}

export function ConsciousnessView({ onDataChanged }: ConsciousnessViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedTrace, setExpandedTrace] = useState<Record<string, boolean>>({});
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadMessages = async () => {
    try {
      const data = await api.getChat();
      setMessages(data.messages);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMessages();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendText = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await api.sendChat(clean);
      setMessages((prev) => [...prev, res.userMessage, res.reply]);
      setInput('');
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendText(input);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Dialogue Column */}
      <div className="lg:col-span-8 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg flex flex-col min-h-[620px] max-h-[78vh]">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Creator Aman Verma ↔ ELYON Dialogue
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Every response declares epistemic status, source citations, and retrieval reasoning. Uncertain facts are never presented as verified.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono text-slate-600 dark:text-slate-400">
            <span className="text-emerald-700 dark:text-emerald-400">◆ KNOWN/VERIFIED</span>
            <span className="text-sky-700 dark:text-sky-400">◇ LEARNED</span>
            <span className="text-slate-600 dark:text-slate-400">○ UNKNOWN</span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">Loading dialogue history from SQLite...</p>
          ) : (
            messages.map((msg) => {
              const isCreator = msg.role === 'creator';
              const traceOpen = Boolean(expandedTrace[msg.id]);
              const displayContent = isCreator ? msg.content : cleanReplyProse(msg.content) || msg.content;
              return (
                <article
                  key={msg.id}
                  className={`rounded-lg border p-4 ${
                    isCreator
                      ? 'bg-sky-50 dark:bg-[#141C2B] border-sky-200 dark:border-slate-700/80 ml-0 lg:ml-12'
                      : 'bg-slate-50 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-800 mr-0 lg:mr-8'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-800/70">
                    <div className="flex items-center gap-2.5">
                      <span className="font-display text-xs font-semibold text-slate-900 dark:text-slate-200">
                        {isCreator ? 'Aman Verma (Creator)' : 'ELYON'}
                      </span>
                      <span className="font-mono text-xs text-slate-500">
                        {new Date(msg.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                    {!isCreator && <EpistemicLabel status={msg.epistemicStatus} confidence={msg.confidence} />}
                  </div>

                  <p className="mt-3 text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {displayContent}
                  </p>

                  {/* Sources */}
                  {!isCreator && msg.sources.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800/60 space-y-1">
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Sources</p>
                      <ul className="space-y-1">
                        {msg.sources.map((src, i) => (
                          <li key={i} className="text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2">
                            <span className="truncate">{src.title}</span>
                            {src.url && (src.url.startsWith('https://') || src.url.startsWith('http://')) && (
                              <a
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400 hover:text-sky-600 dark:hover:text-sky-300 shrink-0"
                              >
                                <span>Source</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Expandable Reasoning & Provenance Trace */}
                  {!isCreator && msg.reasoningTrace.length > 0 && (
                    <div className="mt-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTrace((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                        }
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

                  {/* Suggested Next Directions */}
                  {!isCreator && msg.suggestedDirections.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800/60 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-500">Next directions:</span>
                      {msg.suggestedDirections.map((dir, i) => {
                        const isResearchCmd = dir.toLowerCase().startsWith('research ');
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={() => {
                              if (isResearchCmd) {
                                void sendText(dir.replace(/"/g, ''));
                              } else {
                                setInput(dir);
                              }
                            }}
                            className="text-xs text-sky-700 dark:text-sky-400 hover:text-sky-600 dark:hover:text-sky-300 underline underline-offset-2"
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
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="px-5 py-2 text-xs text-rose-700 dark:text-rose-400 border-t border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/20">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <label htmlFor="elyon-dialogue-input" className="sr-only">
            Message to ELYON
          </label>
          <input
            id="elyon-dialogue-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder='Ask a question, "research Information", or "teach: Apple = A fruit that grows on trees"'
            className="flex-1 bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>{sending ? 'Processing...' : 'Send'}</span>
          </button>
        </form>
      </div>

      {/* Side Protocol & Epistemic Reference Column */}
      <aside className="lg:col-span-4 space-y-5">
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">Interaction Commands</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Communicate naturally or issue structured laboratory directives:
          </p>
          <div className="space-y-2.5 text-xs">
            <button
              type="button"
              onClick={() => void sendText('Who are you and what stage are you in?')}
              className="w-full text-left p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] hover:border-slate-400 dark:hover:border-slate-600 transition-colors"
            >
              <span className="font-mono text-sky-700 dark:text-sky-400 block">Inspect identity &amp; stage</span>
              <span className="text-slate-600 dark:text-slate-400">&quot;Who are you and what stage are you in?&quot;</span>
            </button>
            <button
              type="button"
              onClick={() => void sendText('research Information')}
              className="w-full text-left p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] hover:border-slate-400 dark:hover:border-slate-600 transition-colors"
            >
              <span className="font-mono text-sky-700 dark:text-sky-400 block">Trigger live public web research</span>
              <span className="text-slate-600 dark:text-slate-400">&quot;research Information&quot;</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void sendText('teach: Apple = Apple is an edible fruit produced by an apple tree and associated with food and nutrition.')
              }
              className="w-full text-left p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] hover:border-slate-400 dark:hover:border-slate-600 transition-colors"
            >
              <span className="font-mono text-sky-700 dark:text-sky-400 block">Direct Creator teaching</span>
              <span className="text-slate-600 dark:text-slate-400">&quot;teach: Apple = Apple is an edible fruit...&quot;</span>
            </button>
            <button
              type="button"
              onClick={() => void sendText('What is quantum entanglement?')}
              className="w-full text-left p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] hover:border-slate-400 dark:hover:border-slate-600 transition-colors"
            >
              <span className="font-mono text-sky-700 dark:text-sky-400 block">Test epistemic honesty (unknown gap)</span>
              <span className="text-slate-600 dark:text-slate-400">&quot;What is quantum entanglement?&quot;</span>
            </button>
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-2.5">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Epistemic Classification Legend
          </h3>
          <dl className="space-y-2 text-xs">
            <div className="flex items-start justify-between gap-3">
              <dt><EpistemicLabel status="KNOWN" /></dt>
              <dd className="text-slate-600 dark:text-slate-400 text-right">Foundational identity or system invariant</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt><EpistemicLabel status="VERIFIED" /></dt>
              <dd className="text-slate-600 dark:text-slate-400 text-right">Corroborated by 2+ independent sources</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt><EpistemicLabel status="LEARNED" /></dt>
              <dd className="text-slate-600 dark:text-slate-400 text-right">Single source or direct Creator teaching</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt><EpistemicLabel status="INFERRED" /></dt>
              <dd className="text-slate-600 dark:text-slate-400 text-right">Derived via local reasoning or context</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt><EpistemicLabel status="UNVERIFIED" /></dt>
              <dd className="text-slate-600 dark:text-slate-400 text-right">Flagged contradiction or low reliability</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt><EpistemicLabel status="UNKNOWN" /></dt>
              <dd className="text-slate-600 dark:text-slate-400 text-right">Absent from memory; queued for learning</dd>
            </div>
          </dl>
        </div>
      </aside>
    </div>
  );
}
