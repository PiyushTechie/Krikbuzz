import type { Ball, InningsSummary } from '@krikbuzz/shared';

interface Props {
  balls: Ball[];
  summaries: InningsSummary[];
  loading: boolean;
}

function ballBadge(ball: Ball): { label: string; cls: string } {
  if (ball.isWicket) return { label: 'W', cls: 'bg-rose-600 text-white' };
  if (ball.extraType === 'wide') return { label: 'WD', cls: 'bg-amber-400 text-slate-900' };
  if (ball.extraType === 'noball') return { label: 'NB', cls: 'bg-amber-400 text-slate-900' };
  if (ball.runsBat === 6) return { label: '6', cls: 'bg-[#009270] text-white' };
  if (ball.runsBat === 4) return { label: '4', cls: 'bg-sky-600 text-white' };
  if (ball.runsTotal === 0) return { label: '•', cls: 'bg-slate-200 text-slate-700' };
  return { label: String(ball.runsTotal), cls: 'bg-slate-700 text-white' };
}

export function BallFeed({ balls, summaries, loading }: Props) {
  const recentBalls = [...balls].reverse();

  return (
    <section aria-label="Ball by ball commentary" className="space-y-3">
      {summaries.map((sum) => (
        <article
          key={`sum-${sum.innings}`}
          className="rounded border border-emerald-200 bg-emerald-50 p-4"
        >
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#007a5e]">
            Innings {sum.innings} Summary · AI Highlights
          </h3>
          <p className="mt-1.5 text-sm text-slate-800">{sum.summary}</p>
          <ul className="mt-2 space-y-1 text-xs text-slate-700 list-disc list-inside">
            {sum.highlights.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </article>
      ))}

      <div className="overflow-hidden rounded border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Live Commentary
          </h2>
          <span className="text-[11px] tabular-nums text-slate-500">{balls.length} balls</span>
        </div>

        {loading ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : recentBalls.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            Waiting for the first delivery…
          </p>
        ) : (
          <ul className="divide-y divide-slate-100" aria-live="polite">
            {recentBalls.map((ball) => {
              const badge = ballBadge(ball);
              return (
                <li
                  key={ball.seq}
                  className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50/70"
                >
                  <div className="flex w-10 shrink-0 flex-col items-center gap-1 pt-0.5">
                    <span className="font-display text-xs font-bold tabular-nums text-slate-800">
                      {ball.over}.{ball.ballInOver}
                    </span>
                    <span
                      className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[10px] font-bold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 text-[13px] leading-relaxed text-slate-800">
                    <span className="font-semibold text-slate-900">
                      {ball.bowler} to {ball.striker}:{' '}
                    </span>
                    <span className="text-slate-600">
                      {ball.commentary ?? 'Generating AI commentary…'}
                    </span>
                    <span className="ml-2 text-[10px] tabular-nums text-slate-400">
                      #{ball.seq}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
