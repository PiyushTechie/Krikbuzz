import { computePlayerStats, type Ball, type Scorecard } from '@krikbuzz/shared';

interface Props {
  balls: Ball[];
  scorecard: Scorecard | null;
}

export function ScorecardPanel({ balls, scorecard }: Props) {
  const { batters, bowlers } = computePlayerStats(balls);

  return (
    <section aria-label="Full scorecard" className="space-y-4">
      <div className="overflow-hidden rounded border border-slate-200 bg-white">
        <div className="flex items-center justify-between bg-[#009270] px-4 py-2 text-xs font-bold text-white">
          <span>Batting Scorecard</span>
          <span className="font-display tabular-nums">
            {scorecard ? `${scorecard.runs}/${scorecard.wickets} (${scorecard.overs})` : '0/0 (0.0)'}
          </span>
        </div>

        {batters.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            No batting stats recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-semibold">Batter</th>
                  <th className="px-3 py-2 text-right font-semibold">R</th>
                  <th className="px-3 py-2 text-right font-semibold">B</th>
                  <th className="px-3 py-2 text-right font-semibold">4s</th>
                  <th className="px-3 py-2 text-right font-semibold">6s</th>
                  <th className="px-4 py-2 text-right font-semibold">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batters.map((b) => (
                  <tr key={b.name} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-sky-700">
                      {b.name}
                      {!b.isOut && <span className="ml-1 text-emerald-600 font-bold">*</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right font-display font-bold tabular-nums text-slate-900">
                      {b.runs}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">{b.balls}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">{b.fours}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">{b.sixes}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                      {b.strikeRate.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded border border-slate-200 bg-white">
        <div className="bg-slate-700 px-4 py-2 text-xs font-bold text-white">
          Bowling Figures
        </div>

        {bowlers.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            No bowling stats recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-semibold">Bowler</th>
                  <th className="px-3 py-2 text-right font-semibold">O</th>
                  <th className="px-3 py-2 text-right font-semibold">R</th>
                  <th className="px-3 py-2 text-right font-semibold">W</th>
                  <th className="px-4 py-2 text-right font-semibold">ECON</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bowlers.map((bw) => (
                  <tr key={bw.name} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-sky-700">{bw.name}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">{bw.overs}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">{bw.runs}</td>
                    <td className="px-3 py-2.5 text-right font-display font-bold tabular-nums text-slate-900">
                      {bw.wickets}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
