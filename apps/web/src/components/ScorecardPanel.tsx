import {
  computePlayerStats,
  formatOvers,
  type Ball,
  type MatchSummary,
  type Scorecard,
} from '@krikbuzz/shared';
import { useState } from 'react';

interface Props {
  balls: Ball[];
  scorecard: Scorecard | null;
  match?: MatchSummary | null;
}

const SQUAD_A = ['R. Sharma', 'S. Gill', 'V. Kohli', 'S. Yadav', 'H. Pandya', 'R. Jadeja', 'K. Rahul', 'A. Patel', 'J. Bumrah', 'M. Shami', 'K. Yadav'];
const SQUAD_B = ['T. Head', 'D. Warner', 'M. Marsh', 'S. Smith', 'G. Maxwell', 'M. Stoinis', 'J. Inglis', 'P. Cummins', 'M. Starc', 'A. Zampa', 'J. Hazlewood'];

interface FallOfWicket {
  batter: string;
  score: string;
  over: string;
}

interface Partnership {
  batter1: string;
  runs1: number;
  balls1: number;
  batter2: string;
  runs2: number;
  balls2: number;
  totalRuns: number;
  totalBalls: number;
}

export function ScorecardPanel({ balls, scorecard, match }: Props) {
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
  const battingTeam = activeInn === 1 ? teamA : teamB;
  const squad = activeInn === 1 ? SQUAD_A : SQUAD_B;
  const { batters: rawBatters, bowlers } = computePlayerStats(innBalls);
  // Keep scorecard rows locked in true batting order (never reshuffle by runs!)
  const orderIndex = (name: string) => {
    const idx = squad.indexOf(name);
    return idx === -1 ? 999 : idx;
  };
  const batters = [...rawBatters].sort((a, b) => orderIndex(a.name) - orderIndex(b.name));

  // Extras breakdown
  let byes = 0;
  let legbyes = 0;
  let wides = 0;
  let noballs = 0;
  for (const b of innBalls) {
    if (b.extraType === 'bye') byes += b.runsExtra;
    else if (b.extraType === 'legbye') legbyes += b.runsExtra;
    else if (b.extraType === 'wide') wides += b.runsExtra;
    else if (b.extraType === 'noball') noballs += b.runsExtra;
  }
  const totalExtras = byes + legbyes + wides + noballs;

  // Bowler extras (NB, WD) & maidens
  const bowlerExtras = new Map<string, { nb: number; wd: number; maidens: number }>();
  const overRunsByBowler = new Map<string, { bowler: string; runs: number; legal: number }>();
  for (const b of innBalls) {
    const entry = bowlerExtras.get(b.bowler) ?? { nb: 0, wd: 0, maidens: 0 };
    if (b.extraType === 'noball') entry.nb += 1;
    if (b.extraType === 'wide') entry.wd += 1;
    bowlerExtras.set(b.bowler, entry);

    const ovKey = `${b.over}:${b.bowler}`;
    const ov = overRunsByBowler.get(ovKey) ?? { bowler: b.bowler, runs: 0, legal: 0 };
    ov.runs += b.runsTotal;
    if (b.isLegal) ov.legal += 1;
    overRunsByBowler.set(ovKey, ov);
  }
  for (const ov of overRunsByBowler.values()) {
    if (ov.legal === 6 && ov.runs === 0) {
      const e = bowlerExtras.get(ov.bowler);
      if (e) e.maidens += 1;
    }
  }

  // Dismissal text map
  const dismissalMap = new Map<string, string>();
  for (const b of innBalls) {
    if (b.isWicket) {
      const wt = b.wicketType ?? 'out';
      dismissalMap.set(
        b.striker,
        wt === 'bowled'
          ? `b ${b.bowler}`
          : wt === 'lbw'
            ? `lbw b ${b.bowler}`
            : wt === 'run_out'
              ? `run out`
              : `c & b ${b.bowler}`
      );
    }
  }

  // Fall of Wickets & Partnerships
  const fallOfWickets: FallOfWicket[] = [];
  const partnerships: Partnership[] = [];
  let runningRuns = 0;
  let runningWkts = 0;
  let p: Partnership | null = null;

  for (const b of innBalls) {
    runningRuns += b.runsTotal;
    if (!p) {
      p = {
        batter1: b.striker,
        runs1: 0,
        balls1: 0,
        batter2: b.nonStriker,
        runs2: 0,
        balls2: 0,
        totalRuns: 0,
        totalBalls: 0,
      };
    }
    if (b.striker === p.batter1) {
      p.runs1 += b.runsBat;
      if (b.extraType !== 'wide') p.balls1 += 1;
    } else {
      p.runs2 += b.runsBat;
      if (b.extraType !== 'wide') p.balls2 += 1;
    }
    p.totalRuns += b.runsTotal;
    if (b.isLegal) p.totalBalls += 1;

    if (b.isWicket) {
      runningWkts += 1;
      fallOfWickets.push({
        batter: b.striker,
        score: `${runningRuns}-${runningWkts}`,
        over: `${b.over}.${b.ballInOver}`,
      });
      partnerships.push(p);
      p = null;
    }
  }
  if (p && p.totalBalls > 0) partnerships.push(p);

  const battedNames = new Set(batters.map((b) => b.name));
  const yetToBat = squad.filter((name) => !battedNames.has(name));

  const innScore = scorecard?.innings.find((i) => i.innings === activeInn);
  const innLegalBalls = innBalls.filter((b) => b.isLegal).length;
  const innOvers = innScore?.overs ?? formatOvers(innLegalBalls);
  const innRuns = innScore?.runs ?? runningRuns;
  const innWkts = innScore?.wickets ?? runningWkts;
  const innRR = innScore?.runRate ?? 0;

  // Powerplay runs (overs 0 & 1 for 5-over match)
  const powerplayLimit = Math.min(2, match?.oversLimit ?? 5);
  const ppRuns = innBalls
    .filter((b) => b.over < powerplayLimit)
    .reduce((sum, b) => sum + b.runsTotal, 0);

  const maxLegalBalls = (match?.oversLimit ?? 5) * 6;
  const ballsRemaining = Math.max(0, maxLegalBalls - (scorecard?.legalBalls ?? 0));
  const runsNeeded =
    scorecard?.target != null ? Math.max(0, scorecard.target - scorecard.runs) : null;

  return (
    <section aria-label="Full scorecard" className="space-y-3 rounded border border-slate-200 bg-white p-4">
      {/* Live status line */}
      {runsNeeded != null && ballsRemaining > 0 && (
        <p className="text-[13px] font-medium text-[#d0021b]">
          {teamB} need {runsNeeded} runs in {ballsRemaining} balls
        </p>
      )}

      {/* Innings switcher pills (like Cricbuzz ADS (2nd Inn) | SYT (1st Inn)) */}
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

      {/* Emerald Innings Header + Batting Table */}
      <div className="overflow-hidden rounded border border-slate-200">
        <div className="flex items-center justify-between bg-[#009270] px-4 py-2 text-[13px] font-bold text-white">
          <span>{battingTeam}</span>
          <span className="tabular-nums">
            {innRuns}-{innWkts} ({innOvers} Ov)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-[#f0f1f0] text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-2">Batter</th>
                <th className="px-2 py-2"></th>
                <th className="px-2.5 py-2 text-right">R</th>
                <th className="px-2.5 py-2 text-right">B</th>
                <th className="px-2.5 py-2 text-right">4s</th>
                <th className="px-2.5 py-2 text-right">6s</th>
                <th className="px-4 py-2 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {batters.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-4 text-center text-slate-400">
                    No batting stats recorded yet.
                  </td>
                </tr>
              ) : (
                batters.map((b) => (
                  <tr key={b.name} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-[#1866db] whitespace-nowrap">
                      {b.name}
                    </td>
                    <td className="px-2 py-2.5 text-[11px] text-slate-500 whitespace-nowrap">
                      {b.isOut ? dismissalMap.get(b.name) ?? 'out' : 'batting'}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-slate-900">
                      {b.runs}
                    </td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums text-slate-600">{b.balls}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums text-slate-600">{b.fours}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums text-slate-600">{b.sixes}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                      {b.strikeRate.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}

              {/* Extras */}
              <tr className="bg-slate-50/40">
                <td className="px-4 py-2.5 font-semibold text-slate-800" colSpan={2}>
                  Extras
                </td>
                <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-slate-900">
                  {totalExtras}
                </td>
                <td className="px-4 py-2.5 text-[11px] text-slate-600" colSpan={4}>
                  (b {byes}, lb {legbyes}, w {wides}, nb {noballs})
                </td>
              </tr>

              {/* Total */}
              <tr className="bg-slate-50/40">
                <td className="px-4 py-2.5 font-bold text-slate-900" colSpan={2}>
                  Total
                </td>
                <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-slate-900">
                  {innRuns}-{innWkts}
                </td>
                <td className="px-4 py-2.5 text-[12px] text-slate-600" colSpan={4}>
                  ({innOvers} Overs, RR: {innRR.toFixed(2)})
                </td>
              </tr>

              {/* Yet to Bat */}
              {yetToBat.length > 0 && (
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-slate-800 align-top" colSpan={2}>
                    Yet to Bat
                  </td>
                  <td className="px-4 py-2.5 text-[12px] text-[#1866db] leading-relaxed" colSpan={5}>
                    {yetToBat.join(', ')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Bowling Table (with M, NB, WD columns like Cricbuzz!) */}
        <div className="overflow-x-auto border-t border-slate-200">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-[#f0f1f0] text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-2">Bowler</th>
                <th className="px-2 py-2 text-right">O</th>
                <th className="px-2 py-2 text-right">M</th>
                <th className="px-2 py-2 text-right">R</th>
                <th className="px-2 py-2 text-right">W</th>
                <th className="px-2 py-2 text-right">NB</th>
                <th className="px-2 py-2 text-right">WD</th>
                <th className="px-4 py-2 text-right">ECO</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bowlers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-4 text-center text-slate-400">
                    No bowling stats recorded yet.
                  </td>
                </tr>
              ) : (
                bowlers.map((bw) => {
                  const ex = bowlerExtras.get(bw.name) ?? { nb: 0, wd: 0, maidens: 0 };
                  return (
                    <tr key={bw.name} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-medium text-[#1866db] whitespace-nowrap">
                        {bw.name}
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-slate-600">{bw.overs}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-slate-600">{ex.maidens}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-slate-600">{bw.runs}</td>
                      <td className="px-2 py-2.5 text-right font-bold tabular-nums text-slate-900">
                        {bw.wickets}
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-slate-600">{ex.nb}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-slate-600">{ex.wd}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                        {bw.economy.toFixed(2)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Fall of Wickets */}
        <div className="border-t border-slate-200">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-[#f0f1f0] text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-2">Fall of Wickets</th>
                <th className="px-4 py-2 text-center">Score</th>
                <th className="px-4 py-2 text-right">Over</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fallOfWickets.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-3 text-slate-400">
                    No wickets have fallen yet.
                  </td>
                </tr>
              ) : (
                fallOfWickets.map((fw, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-2 font-medium text-[#1866db]">{fw.batter}</td>
                    <td className="px-4 py-2 text-center font-semibold tabular-nums text-slate-800">
                      {fw.score}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-slate-600">{fw.over}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Powerplays */}
        <div className="border-t border-slate-200">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-[#f0f1f0] text-[11px] font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-2">Powerplays</th>
                <th className="px-4 py-2 text-center">Overs</th>
                <th className="px-4 py-2 text-right">Runs</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="px-4 py-2 text-slate-700">Mandatory</td>
                <td className="px-4 py-2 text-center tabular-nums text-slate-600">
                  0.1 - {powerplayLimit}
                </td>
                <td className="px-4 py-2 text-right font-semibold tabular-nums text-slate-900">
                  {ppRuns}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Partnerships */}
        <div className="border-t border-slate-200">
          <div className="bg-[#f0f1f0] px-4 py-2 text-[11px] font-semibold text-slate-600">
            Partnerships
          </div>
          <div className="divide-y divide-slate-100 text-[12px]">
            {partnerships.length === 0 ? (
              <p className="px-4 py-3 text-slate-400">No partnerships yet.</p>
            ) : (
              partnerships.map((pt, idx) => (
                <div key={idx} className="grid grid-cols-3 items-center gap-2 px-4 py-2">
                  <span className="truncate font-medium text-[#1866db]">
                    {pt.batter1}{' '}
                    <span className="text-slate-500 tabular-nums">
                      {pt.runs1}({pt.balls1})
                    </span>
                  </span>
                  <span className="text-center font-bold tabular-nums text-slate-800">
                    {pt.totalRuns}({pt.totalBalls})
                  </span>
                  <span className="truncate text-right font-medium text-[#1866db]">
                    <span className="text-slate-500 tabular-nums">
                      {pt.runs2}({pt.balls2})
                    </span>{' '}
                    {pt.batter2}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* INFO Block at bottom (matching Cricbuzz screenshot #3) */}
      <div className="overflow-hidden rounded border border-slate-200 bg-white">
        <div className="bg-[#e6f0ec] px-4 py-2 text-[12px] font-bold uppercase tracking-wider text-[#007a5e]">
          Info
        </div>
        <dl className="divide-y divide-slate-100 text-[12px]">
          {[
            ['Match', `${shortA} vs ${shortB} • Live T20 Demo • Krikbuzz Live Trophy`],
            ['Series', 'Krikbuzz Live Trophy'],
            ['Format', 'T20'],
            ['Overs', String(match?.oversLimit ?? 5)],
            ['Toss', `${teamA} won the toss and opted to Bat`],
            ['Venue', 'Krikbuzz Live Demo Arena'],
            [`${teamA} Squad`, SQUAD_A.join(', ')],
            [`${teamB} Squad`, SQUAD_B.join(', ')],
          ].map(([k, v]) => (
            <div key={k} className="grid grid-cols-1 gap-1 px-4 py-2.5 sm:grid-cols-4">
              <dt className="font-semibold text-slate-800">{k}</dt>
              <dd className="text-slate-600 sm:col-span-3">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
