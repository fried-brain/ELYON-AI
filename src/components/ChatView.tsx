import React, { useState } from 'react';
import { Check, MessageSquarePlus, PanelLeft, Pencil, Trash2, X } from 'lucide-react';
import type { ChatMessage, ChatSession } from '../core/types';
import { ChatMessageList } from './ChatMessageList';
import { ChatComposer } from './ChatComposer';

interface ChatViewProps {
  sessions: ChatSession[];
  activeSession: ChatSession | null;
  messages: ChatMessage[];
  loadingMessages: boolean;
  sending: boolean;
  error: string | null;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  onRenameSession: (id: string, title: string) => void;
  onDeleteSession: (id: string) => void;
  onToggleAutoResearch: (sessionId: string, nextValue: boolean) => void;
  onSendMessage: (text: string) => Promise<void>;
}

export function ChatView({
  sessions,
  activeSession,
  messages,
  loadingMessages,
  sending,
  error,
  onSelectSession,
  onCreateSession,
  onRenameSession,
  onDeleteSession,
  onToggleAutoResearch,
  onSendMessage,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [mobileThreadsOpen, setMobileThreadsOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const handleSend = async (text: string) => {
    setInput('');
    await onSendMessage(text);
  };

  const beginRename = (session: ChatSession) => {
    setEditingId(session.id);
    setEditTitle(session.title);
  };

  const commitRename = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    const trimmed = editTitle.trim();
    if (trimmed) {
      onRenameSession(id, trimmed);
    }
    setEditingId(null);
  };

  const renderThreadList = () => (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">Saved Threads</h2>
        <button
          type="button"
          onClick={() => {
            onCreateSession();
            setMobileThreadsOpen(false);
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 transition-colors whitespace-nowrap"
        >
          <MessageSquarePlus className="w-3.5 h-3.5" />
          <span>New Chat</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {sessions.map((session) => {
          const isActive = activeSession?.id === session.id;
          const isEditing = editingId === session.id;

          if (isEditing) {
            return (
              <form
                key={session.id}
                onSubmit={(e) => commitRename(e, session.id)}
                className="p-2 rounded-md border border-sky-500/60 bg-white dark:bg-[#0F141E] flex items-center gap-1.5"
              >
                <label htmlFor={`rename-${session.id}`} className="sr-only">
                  Rename chat thread
                </label>
                <input
                  id={`rename-${session.id}`}
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  autoFocus
                  className="flex-1 min-w-0 bg-slate-50 dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="submit"
                  aria-label="Save thread title"
                  className="p-1 text-emerald-700 dark:text-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-300 rounded"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  aria-label="Cancel rename"
                  className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            );
          }

          return (
            <div
              key={session.id}
              className={`group rounded-md border transition-colors ${
                isActive
                  ? 'border-sky-300 dark:border-sky-500/40 bg-sky-50 dark:bg-sky-500/10'
                  : 'border-transparent hover:border-slate-200 dark:hover:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="flex items-start justify-between gap-1.5 px-2.5 py-2">
                <button
                  type="button"
                  onClick={() => {
                    onSelectSession(session.id);
                    setMobileThreadsOpen(false);
                  }}
                  aria-current={isActive ? 'true' : undefined}
                  className="flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded"
                >
                  <span
                    className={`block text-xs font-medium truncate ${
                      isActive ? 'text-sky-900 dark:text-sky-200' : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {session.title}
                  </span>
                  <span className="block font-mono text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {session.messageCount} {session.messageCount === 1 ? 'msg' : 'msgs'} ·{' '}
                    {new Date(session.updatedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                  </span>
                </button>

                <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                  <button
                    type="button"
                    onClick={() => beginRename(session)}
                    aria-label={`Rename thread ${session.title}`}
                    className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 rounded"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSession(session.id)}
                    aria-label={`Delete thread ${session.title}`}
                    className="p-1 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 rounded"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-500">
        {sessions.length} SQLite {sessions.length === 1 ? 'thread' : 'threads'} persisted
      </div>
    </div>
  );

  return (
    <div className="relative border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg flex min-h-[580px] h-[calc(100vh-8.5rem)] overflow-hidden">
      {/* Desktop Saved Threads Sidebar */}
      <aside
        aria-label="Saved Chat Threads"
        className="hidden lg:flex lg:flex-col w-72 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0C1018]"
      >
        {renderThreadList()}
      </aside>

      {/* Mobile Thread Drawer */}
      {mobileThreadsOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 dark:bg-black/70"
            onClick={() => setMobileThreadsOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-80 max-w-[85vw] bg-slate-50 dark:bg-[#0C1018] border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">Chat Threads</span>
              <button
                type="button"
                onClick={() => setMobileThreadsOpen(false)}
                aria-label="Close threads drawer"
                className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0">{renderThreadList()}</div>
          </aside>
        </div>
      )}

      {/* Main Active Conversation Column */}
      <section className="flex-1 min-w-0 flex flex-col">
        <header className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0C1018] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileThreadsOpen(true)}
              aria-label="Open saved chat threads"
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white border border-slate-300 dark:border-slate-700 rounded-md"
            >
              <PanelLeft className="w-3.5 h-3.5" />
              <span>Threads</span>
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeSession?.title ?? 'Chat with ELYON'}
              </h2>
              <p className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate">
                {activeSession?.lastTopic
                  ? `Active context: ${activeSession.lastTopic} · Local engine + public research`
                  : 'Local engine + automatic zero-key public web research'}
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2.5 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
            <span>{messages.length} {messages.length === 1 ? 'message' : 'messages'}</span>
            <span aria-hidden="true">·</span>
            <span className={activeSession?.autoResearch ? 'text-sky-700 dark:text-sky-400' : 'text-slate-500'}>
              {activeSession?.autoResearch ? 'Auto-Research On' : 'Local Memory Only'}
            </span>
          </div>
        </header>

        <ChatMessageList
          messages={messages}
          loading={loadingMessages}
          sending={sending}
          autoResearch={activeSession?.autoResearch ?? true}
          onSendPrompt={(prompt) => void handleSend(prompt)}
          onFillInput={(text) => setInput(text)}
        />

        {error && (
          <div className="px-4 py-2 text-xs text-rose-800 dark:text-rose-300 border-t border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30">
            {error}
          </div>
        )}

        <ChatComposer
          value={input}
          onChange={setInput}
          onSend={(text) => void handleSend(text)}
          sending={sending}
          autoResearch={activeSession?.autoResearch ?? true}
          onToggleAutoResearch={() => {
            if (activeSession) {
              onToggleAutoResearch(activeSession.id, !activeSession.autoResearch);
            }
          }}
          inputId="elyon-main-chat-input"
        />
      </section>
    </div>
  );
}
