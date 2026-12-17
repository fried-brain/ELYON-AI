import type { EpistemicStatus } from '../core/types';

const CONFIG: Record<EpistemicStatus, { glyph: string; color: string; label: string }> = {
  KNOWN: { glyph: '◆', color: 'text-emerald-400', label: 'KNOWN' },
  VERIFIED: { glyph: '◆', color: 'text-emerald-400', label: 'VERIFIED' },
  LEARNED: { glyph: '◇', color: 'text-sky-400', label: 'LEARNED' },
  INFERRED: { glyph: '△', color: 'text-amber-400', label: 'INFERRED' },
  UNVERIFIED: { glyph: '▽', color: 'text-rose-400', label: 'UNVERIFIED' },
  UNKNOWN: { glyph: '○', color: 'text-slate-400', label: 'UNKNOWN' },
};

/**
 * Clean, non-pill typographic epistemic marker using both glyph and color for WCAG accessibility.
 */
export function EpistemicLabel({ status, confidence }: { status: EpistemicStatus; confidence?: number }) {
  const cfg = CONFIG[status] ?? CONFIG.UNKNOWN;
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium tracking-wide whitespace-nowrap shrink-0 ${cfg.color}`}>
      <span aria-hidden="true">{cfg.glyph}</span>
      <span>{cfg.label}</span>
      {typeof confidence === 'number' && status !== 'UNKNOWN' && (
        <span className="text-slate-400 tabular-nums">{Math.round(confidence * 100)}%</span>
      )}
    </span>
  );
}
