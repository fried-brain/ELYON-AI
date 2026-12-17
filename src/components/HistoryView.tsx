import { useEffect, useState } from 'react';
import { api } from '../api';
import type { AuditLogEntry, IdentityRecord, MemoryEntry } from '../core/types';
import { CheckCircle2, ShieldAlert } from 'lucide-react';

export function HistoryView() {
  const [identity, setIdentity] = useState<IdentityRecord | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [episodic, setEpisodic] = useState<MemoryEntry[]>([]);

  useEffect(() => {
    api.getHistory().then((res) => {
      setIdentity(res.identity);
      setAuditLogs(res.auditLogs);
      setEpisodic(res.episodic);
    });
  }, []);

  return (
    <div className="space-y-6">
      {/* 10-Step First Boot Sequence Verification Record */}
      {identity && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                First Boot Sequence Record (10 Steps)
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Executed at {new Date(identity.initializedAt).toLocaleString()} for {identity.name} (Creator: {identity.creator}).
              </p>
            </div>
            <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400">BOOT DIAGNOSTIC PASSED</span>
          </div>

          <ol className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
            {identity.bootSteps.map((s) => (
              <li
                key={s.step}
                className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] flex items-start gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    {s.step}. {s.label}
                  </p>
                  <p className="text-slate-600 dark:text-slate-400 mt-0.5">{s.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Episodic Timeline & Security Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-3">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Learning & Developmental Timeline ({episodic.length})
          </h3>
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/70">
            {episodic.map((ep) => (
              <div key={ep.id} className="py-3 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-900 dark:text-slate-100">{ep.title}</span>
                  <span className="font-mono text-slate-500 tabular-nums shrink-0">
                    {new Date(ep.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{ep.content}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141E] rounded-lg p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Immutable Security & Execution Audit Log ({auditLogs.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/70">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-2.5 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2 font-mono">
                  <span
                    className={
                      log.severity === 'SECURITY'
                        ? 'text-amber-700 dark:text-amber-400'
                        : log.severity === 'WARNING'
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-sky-700 dark:text-sky-400'
                    }
                  >
                    {log.action} · {log.actor}
                  </span>
                  <span className="text-slate-500 tabular-nums shrink-0">
                    {new Date(log.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-300">{log.details}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
