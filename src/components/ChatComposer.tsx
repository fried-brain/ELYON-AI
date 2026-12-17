import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Globe, Send, Terminal } from 'lucide-react';
import { filterSlashCommands } from '../core/chatRouter';

interface ChatComposerProps {
  value: string;
  onChange: (next: string) => void;
  onSend: (text: string) => void;
  sending: boolean;
  autoResearch: boolean;
  onToggleAutoResearch: () => void;
  inputId: string;
  compact?: boolean;
  placeholder?: string;
}

export function ChatComposer({
  value,
  onChange,
  onSend,
  sending,
  autoResearch,
  onToggleAutoResearch,
  inputId,
  compact = false,
  placeholder = 'Ask ELYON anything, or type / for commands...',
}: ChatComposerProps) {
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [paletteDismissed, setPaletteDismissed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const matchingCommands = useMemo(() => filterSlashCommands(value), [value]);
  const showPalette = !paletteDismissed && matchingCommands.length > 0;

  useEffect(() => {
    setHighlightedIdx(0);
    setPaletteDismissed(false);
  }, [value]);

  const applyCommand = (insertText: string) => {
    onChange(insertText);
    setPaletteDismissed(true);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showPalette) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev + 1) % matchingCommands.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev - 1 + matchingCommands.length) % matchingCommands.length);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setPaletteDismissed(true);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const chosen = matchingCommands[highlightedIdx];
      if (chosen) applyCommand(chosen.insertText);
    } else if (e.key === 'Enter') {
      const chosen = matchingCommands[highlightedIdx];
      // If user already typed an exact zero-arg command like /stage or /help, let form submit run directly
      if (chosen && value.trim().toLowerCase() !== chosen.command) {
        e.preventDefault();
        applyCommand(chosen.insertText);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = value.trim();
    if (!clean || sending) return;
    onSend(clean);
  };

  return (
    <div className={`relative border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0C1018] ${compact ? 'p-3' : 'p-4'}`}>
      {/* Live Slash Command Palette */}
      {showPalette && (
        <div
          role="listbox"
          aria-label="Slash commands"
          className="absolute left-3 right-3 bottom-full mb-2 z-30 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F141E] shadow-xl overflow-hidden"
        >
          <div className="px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-300">
              <Terminal className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              Slash Commands
            </span>
            <span className="font-mono text-[11px] text-slate-500">↑↓ navigate · Tab/Enter select · Esc close</span>
          </div>
          <ul className="max-h-56 overflow-y-auto divide-y divide-slate-200/80 dark:divide-slate-800/70">
            {matchingCommands.map((cmd, idx) => {
              const active = idx === highlightedIdx;
              return (
                <li key={cmd.command}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onClick={() => applyCommand(cmd.insertText)}
                    className={`w-full text-left px-3 py-2 flex flex-col gap-0.5 transition-colors ${
                      active
                        ? 'bg-sky-50 dark:bg-sky-500/12 text-slate-900 dark:text-slate-100'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-400">
                        {cmd.syntax}
                      </span>
                      {!compact && <span className="font-mono text-[11px] text-slate-500 truncate">{cmd.example}</span>}
                    </div>
                    <span className="text-xs text-slate-600 dark:text-slate-400">{cmd.description}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="flex items-center gap-2">
          <label htmlFor={inputId} className="sr-only">
            Message to ELYON
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            autoComplete="off"
            disabled={sending}
            className={`flex-1 min-w-0 bg-white dark:bg-[#090C12] border border-slate-300 dark:border-slate-700 rounded-md px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 disabled:opacity-60 ${
              compact ? 'py-2' : 'py-2.5'
            }`}
          />
          <button
            type="submit"
            disabled={sending || !value.trim()}
            className={`inline-flex items-center gap-1.5 font-medium rounded-md bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sending ? 'Sending...' : 'Send'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            type="button"
            aria-pressed={autoResearch}
            onClick={onToggleAutoResearch}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border text-xs transition-colors ${
              autoResearch
                ? 'border-sky-300 dark:border-sky-800/80 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-300 hover:border-sky-400 dark:hover:border-sky-700'
                : 'border-slate-300 dark:border-slate-800 bg-white dark:bg-[#090C12] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:border-slate-400 dark:hover:border-slate-700'
            }`}
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>Auto-Research: {autoResearch ? 'On' : 'Off'}</span>
          </button>

          <span className="text-slate-500 font-mono text-[11px]">
            Type / for commands
            {!compact && <span className="hidden sm:inline"> · Zero external AI API keys</span>}
          </span>
        </div>
      </form>
    </div>
  );
}
