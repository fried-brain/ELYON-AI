import { useState } from 'react';
import { Maximize2, MessageCircle, MessageSquarePlus, X } from 'lucide-react';
import type { ChatMessage, ChatSession } from '../core/types';
import { ChatMessageList } from './ChatMessageList';
import { ChatComposer } from './ChatComposer';

interface QuickChatDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hidden?: boolean;
  sessions: ChatSession[];
  activeSession: ChatSession | null;
  messages: ChatMessage[];
  loadingMessages: boolean;
  sending: boolean;
  error: string | null;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  onToggleAutoResearch: (sessionId: string, nextValue: boolean) => void;
  onSendMessage: (text: string) => Promise<void>;
  onExpandToFullChat: () => void;
}

export function QuickChatDrawer({
  open,
  onOpenChange,
  hidden = false,
  sessions,
  activeSession,
  messages,
  loadingMessages,
  sending,
  error,
  onSelectSession,
  onCreateSession,
  onToggleAutoResearch,
  onSendMessage,
  onExpandToFullChat,
}: QuickChatDrawerProps) {
  const [input, setInput] = useState('');

  if (hidden) return null;

  const handleSend = async (text: string) => {
    setInput('');
    await onSendMessage(text);
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        aria-label="Open Quick-Chat with ELYON"
        className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 h-10 px-3.5 inline-flex items-center gap-2 rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 text-xs font-semibold shadow-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
      >
        <MessageCircle className="w-4 h-4 shrink-0" />
        <span>Chat with ELYON</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Quick-Chat with ELYON"
      className="fixed bottom-3 right-3 left-3 sm:left-auto sm:bottom-5 sm:right-5 sm:w-[420px] h-[82vh] sm:h-[600px] max-h-[calc(100vh-1.5rem)] z-50 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F141E] shadow-2xl flex flex-col overflow-hidden"
    >
      <header className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0C1018] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <MessageCircle className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <label htmlFor="quick-chat-thread-select" className="sr-only">
            Active chat thread
          </label>
          <select
            id="quick-chat-thread-select"
            value={activeSession?.id ?? ''}
            onChange={(e) => onSelectSession(e.target.value)}
            className="flex-1 min-w-0 bg-white dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 truncate"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onCreateSession}
            aria-label="Start new chat thread"
            title="New Chat"
            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/60 rounded transition-colors"
          >
            <MessageSquarePlus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onExpandToFullChat}
            aria-label="Expand to full Chat view"
            title="Expand"
            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800/60 rounded transition-colors"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close Quick-Chat drawer"
            title="Close"
            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800/60 rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      <ChatMessageList
        messages={messages}
        loading={loadingMessages}
        sending={sending}
        autoResearch={activeSession?.autoResearch ?? true}
        onSendPrompt={(prompt) => void handleSend(prompt)}
        onFillInput={(text) => setInput(text)}
        compact
      />

      {error && (
        <div className="px-3.5 py-2 text-xs text-rose-800 dark:text-rose-300 border-t border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30">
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
        inputId="elyon-quick-chat-input"
        compact
      />
    </aside>
  );
}
