import { computePlayerStats, type Ball, type MatchSummary, type Scorecard } from '@krikbuzz/shared';
import { useState } from 'react';

interface Props {
  balls: Ball[];
  scorecard: Scorecard | null;
  match?: MatchSummary | null;
}

function ballLabel(b: Ball): string {
  if (b.isWicket) return 'W';
  if (b.extraType === 'wide') return b.runsExtra > 1 ? `Wd${b.runsExtra}` : 'Wd';
  if (b.extraType === 'noball') return b.runsBat > 0 ? `N${b.runsBat}` : 'Nb';
  if (b.extraType === 'legbye') return `L${b.runsExtra}`;
  if (b.extraType === 'bye') return `B${b.runsExtra}`;
  if (b.runsTotal === 0) return '•';
  return String(b.runsTotal);
}

function ballChipClass(b: Ball): string {
  if (b.isWicket) return 'border-rose-600 bg-rose-600 text-white';
  if (b.runsBat === 6) return 'border-[#009270] bg-[#009270] text-white';
  if (b.runsBat === 4) return 'border-[#0b71c9] bg-[#0b71c9] text-white';
  return 'border-slate-200 bg-[#f5f6f5] text-slate-800';
}

export function OversPanel({ balls, scorecard, match }: Props) {
  const teamA = match?.teamA ?? 'India';
  const teamB = match?.teamB ?? 'Australia';
  const shortA = teamA.slice(0, 3).toUpperCase();
  const shortB = teamB.slice(0, 3).toUpperCase();
  const currentInnings = scorecard?.currentInnings ?? 1;

  const activeCycle =
    match?.cycleNumber ??
    (balls.length > 0 ? Math.max(...balls.map((b) => b.cycleNumber)) : 1);
  const cycleBalls = balls.filter((b) => b.cycleNumber === activeCycle);

  const availableInnings = Array.from(new Set(cycleBalls.map((b) => b.innings))).sort((a, b) => a - b);
  if (availableInnings.length === 0) availableInnings.push(1);

  const [selectedInnings, setSelectedInnings] = useState<number>(currentInnings);
  const activeInn = availableInnings.includes(selectedInnings)
    ? selectedInnings
    : availableInnings[availableInnings.length - 1];

  const innBalls = cycleBalls.filter((b) => b.innings === activeInn);
  const { overs } = computePlayerStats(innBalls);

  // Build cumulative score after each over (ascending order first)
  let cumRuns = 0;
  let cumWkts = 0;
  const enrichedOvers = overs.map((ov) => {
    const ovBalls = innBalls.filter((b) => b.over === ov.over);
    cumRuns += ov.runs;
    cumWkts += ov.wickets;
    const bowler = ovBalls[0]?.bowler ?? '—';
    const batters = Array.from(new Set(ovBalls.map((b) => b.striker))).slice(0, 2);
    return {
      ...ov,
      ovBalls,
      cumScore: `${cumRuns}-${cumWkts}`,
      summaryText: `${bowler} to ${batters.join(' & ')}`,
    };
  });

  const displayOvers = [...enrichedOvers].reverse();

  return (
    <section aria-label="Over by over" className="space-y-3 rounded border border-slate-200 bg-white p-4">
      {/* Innings Switcher Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[...availableInnings].reverse().map((inn) => {
          const label = inn === 1 ? `${shortA} (1st Inn)` : `${shortB} (2nd Inn)`;
          const isActive = activeInn === inn;
          return (
            <button
              key={inn}
              type="button"
              onClick={() => setSelectedInnings(inn)}
              className={`rounded-full px-3.5 py-1 text-[12px] font-semibold transition ${
                isActive
                  ? 'bg-[#009270] text-white'
                  : 'bg-[#e6f0ec] text-slate-700 hover:bg-[#d2e5de]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Over-by-Over Table */}
      <div className="overflow-hidden rounded border border-slate-200">
        <div className="grid grid-cols-12 bg-[#e6f7f2] px-4 py-2 text-[11px] font-semibold text-slate-600">
          <span className="col-span-2">Overs</span>
          <span className="col-span-8">Balls</span>
          <span className="col-span-2 text-center">Runs</span>
        </div>

        {displayOvers.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">No overs bowled yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {displayOvers.map((ov) => (
              <div
                key={`${ov.innings}-${ov.over}`}
                className="grid grid-cols-12 items-center gap-2 px-4 py-3 hover:bg-slate-50/70"
              >
                {/* Left: Ov number + cumulative score */}
                <div className="col-span-2">
                  <p className="text-[13px] font-bold text-slate-900">Ov {ov.over + 1}</p>
                  <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">{ov.cumScore}</p>
                </div>

                {/* Center: Bowler to Batters + Square Ball Chips */}
                <div className="col-span-8 min-w-0">
                  <p className="truncate text-[12px] text-slate-600">{ov.summaryText}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {ov.ovBalls.map((b) => (
                      <span
                        key={b.seq}
                        title={`${b.over}.${b.ballInOver} ${b.bowler} to ${b.striker}`}
                        className={`inline-flex h-6 min-w-6 items-center justify-center rounded-[3px] border px-1 text-[11px] font-bold tabular-nums ${ballChipClass(b)}`}
                      >
                        {ballLabel(b)}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Right: Runs in over */}
                <div className="col-span-2 text-center text-[14px] font-bold tabular-nums text-slate-900">
                  {ov.runs}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
