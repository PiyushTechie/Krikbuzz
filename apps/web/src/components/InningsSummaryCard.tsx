import type { InningsSummary } from '@krikbuzz/shared';
import { Trophy } from 'lucide-react';

interface Props {
  summary: InningsSummary;
}

export function InningsSummaryCard({ summary }: Props) {
  return (
    <article className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      {/* Broadcast-style Header */}
      <div className="flex items-center gap-2 bg-gradient-to-r from-[#0a2e5c] to-[#007a5e] px-4 py-2.5 text-white">
        <Trophy className="h-4 w-4 text-amber-300" />
        <h3 className="text-[12px] font-bold uppercase tracking-wider">
          Innings {summary.innings} Wrap
        </h3>
      </div>

      {/* Editorial Body */}
      <div className="p-4">
        <p className="text-[13.5px] font-medium leading-relaxed text-slate-800">
          {summary.summary}
        </p>

        {/* 3 Numbered Highlight Cards */}
        <div className="mt-3.5 grid grid-cols-1 gap-2">
          {summary.highlights.map((highlight, idx) => (
            <div
              key={idx}
              className="flex items-start gap-3 rounded-lg border border-slate-100 bg-slate-50/90 px-3.5 py-2.5"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#009270] text-[11px] font-bold tabular-nums text-white">
                0{idx + 1}
              </span>
              <p className="pt-0.5 text-[12.5px] leading-snug text-slate-700">
                {highlight}
              </p>
            </div>
          ))}
        </div>

        <p className="mt-3 text-right text-[10px] text-slate-400">
          Summarised from live ball-by-ball data •{' '}
          {new Date(summary.createdAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </p>
      </div>
    </article>
  );
}
