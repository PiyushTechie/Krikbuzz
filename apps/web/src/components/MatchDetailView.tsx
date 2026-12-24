import {
  computePlayerStats,
  type Ball,
  type ChatMessage,
  type InningsSummary,
  type LeaderboardEntry,
  type MatchSummary,
  type Scorecard,
  type User,
} from '@krikbuzz/shared';
import { Activity, ClipboardList, Table2, Users } from 'lucide-react';
import { AskMatchPanel } from './AskMatchPanel';
import { BallFeed } from './BallFeed';
import { ChatPanel } from './ChatPanel';
import { OversPanel } from './OversPanel';
import { PredictionsPanel } from './PredictionsPanel';
import type { MatchTab } from './ScoreboardHeader';
import { ScorecardPanel } from './ScorecardPanel';
import { SquadsPanel } from './SquadsPanel';

interface Props {
  matchId: string;
  match: MatchSummary | null;
  scorecard: Scorecard | null;
  balls: Ball[];
  summaries: InningsSummary[];
  chat: ChatMessage[];
  leaderboard: LeaderboardEntry[];
  loading: boolean;
  user: User | null;
  activeTab: MatchTab;
  onTabChange: (tab: MatchTab) => void;
  onBackHome: () => void;
  onRequireAuth: () => void;
}

const MATCH_TABS: Array<{ id: MatchTab; label: string }> = [
  { id: 'info', label: 'Info' },
  { id: 'commentary', label: 'Live' },
  { id: 'scorecard', label: 'Scorecard' },
  { id: 'squads', label: 'Squads' },
  { id: 'points', label: 'Points Table' },
  { id: 'overs', label: 'Overs' },
  { id: 'highlights', label: 'Highlights' },
  { id: 'predictions', label: 'Predictions' },
  { id: 'chat', label: 'Fan Chat' },
  { id: 'ask', label: 'Ask AI' },
];

export function MatchDetailView({
  matchId,
  match,
  scorecard,
  balls,
  summaries,
  chat,
  leaderboard,
  loading,
  user,
  activeTab,
  onTabChange,
  onBackHome,
  onRequireAuth,
}: Props) {
  const teamA = match?.teamA ?? 'India';
  const teamB = match?.teamB ?? 'Australia';
  const shortA = teamA.slice(0, 3).toUpperCase();
  const shortB = teamB.slice(0, 3).toUpperCase();
  const activeInnings = scorecard?.currentInnings ?? 1;
  const activeTeamName = activeInnings === 1 ? teamA : teamB;
  const activeShort = activeInnings === 1 ? shortA : shortB;

  const inn1 = scorecard?.innings.find((i) => i.innings === 1);
  const activeCycle =
    match?.cycleNumber ??
    (balls.length > 0 ? Math.max(...balls.map((b) => b.cycleNumber)) : 1);
  const currentInnBalls = balls.filter(
    (b) => b.cycleNumber === activeCycle && b.innings === activeInnings
  );
  const { batters, bowlers } = computePlayerStats(currentInnBalls);

  const latestBall = currentInnBalls.length > 0 ? currentInnBalls[currentInnBalls.length - 1] : null;
  const notOutBatters = batters.filter((b) => !b.isOut).slice(0, 2);
  const displayBatters = [...(notOutBatters.length > 0 ? notOutBatters : batters.slice(0, 2))];

  // Always show both batters at the crease — even before the non-striker faces a ball
  if (
    latestBall &&
    displayBatters.length === 1 &&
    latestBall.nonStriker &&
    latestBall.nonStriker !== displayBatters[0].name
  ) {
    displayBatters.push({
      name: latestBall.nonStriker,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      strikeRate: 0,
      isOut: false,
    });
  }
  const displayBowlers = bowlers.slice(0, 2);

  const lastWicket = [...currentInnBalls].reverse().find((b) => b.isWicket) ?? null;

  const maxLegalBalls = (match?.oversLimit ?? 5) * 6;
  const legalBowled = scorecard?.legalBalls ?? 0;
  const ballsRemaining = Math.max(0, maxLegalBalls - legalBowled);
  const runsNeeded =
    scorecard?.target != null ? Math.max(0, scorecard.target - scorecard.runs) : null;
  const reqRateNum =
    runsNeeded != null && ballsRemaining > 0 ? (runsNeeded / ballsRemaining) * 6 : null;
  const reqRate = reqRateNum != null ? reqRateNum.toFixed(2) : null;

  // Estimate live win probability bar from CRR vs REQ (purely indicative)
  const rawActiveWinPct =
    reqRateNum == null
      ? Math.min(80, Math.max(30, Math.round(50 + ((scorecard?.runRate ?? 8) - 8) * 3 - (scorecard?.wickets ?? 0) * 4)))
      : runsNeeded === 0
        ? 100
        : Math.min(95, Math.max(10, Math.round(50 + ((scorecard?.runRate ?? 0) - reqRateNum) * 6 - (scorecard?.wickets ?? 0) * 3)));
  const chasingPct = rawActiveWinPct;
  const defendingPct = 100 - chasingPct;

  const recentBalls = currentInnBalls.slice(-8);

  return (
    <div className="space-y-2.5">
      {/* Match Title Card + Rich Horizontal Tabs */}
      <section className="overflow-hidden rounded border border-slate-200 bg-white">
        <div className="px-5 pt-4 pb-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="truncate text-[18px] font-bold leading-snug text-slate-900 sm:text-[20px]">
                {teamA} vs {teamB}, Live T20 Match — Live Cricket Score, Commentary
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-500">
                <span>
                  <strong className="font-semibold text-slate-700">Series:</strong> Krikbuzz Live Trophy
                </span>
                <span>
                  <strong className="font-semibold text-slate-700">Format:</strong> T20
                </span>
                <span>
                  <strong className="font-semibold text-slate-700">Overs:</strong> {match?.oversLimit ?? 5}
                </span>
                <span>
                  <strong className="font-semibold text-slate-700">Date &amp; Time:</strong> Live Today
                </span>
              </p>
            </div>
            <button
              onClick={onBackHome}
              className="shrink-0 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-[#009270] hover:bg-emerald-50"
            >
              ← Home
            </button>
          </div>
        </div>

        {/* Cricbuzz full tab bar */}
        <div
          role="tablist"
          aria-label="Match sections"
          className="mt-1 flex items-center gap-5 overflow-x-auto border-b border-slate-200 px-5 text-[13px] font-semibold"
        >
          {MATCH_TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => onTabChange(t.id)}
              className={`shrink-0 border-b-[3px] py-2.5 transition focus:outline-none ${
                activeTab === t.id
                  ? 'border-[#009270] text-[#009270]'
                  : 'border-transparent text-slate-700 hover:text-slate-950'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-2.5">
          {/* ================= LIVE TAB (Exact deep-blue Cricbuzz Score Card!) ================= */}
          {activeTab === 'commentary' && (
            <>
              <section className="overflow-hidden rounded border-2 border-[#0b3a75] bg-white shadow-sm">
                {/* Deep Navy Score Header */}
                <div className="bg-gradient-to-r from-[#0a2e5c] to-[#0f4587] px-5 py-4 text-white" aria-live="polite">
                  {activeInnings === 2 && inn1 && (
                    <p className="mb-1.5 flex items-center gap-2 text-[14px] font-medium tabular-nums text-sky-100">
                      <img
                        src="https://flagcdn.com/w40/in.png"
                        alt={`${teamA} flag`}
                        className="h-[14px] w-[21px] rounded-[2px] border border-white/30 object-cover"
                      />
                      <span>
                        {shortA} {inn1.runs} - {inn1.wickets} ({inn1.overs})
                      </span>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-2.5 text-[26px] font-bold leading-none tabular-nums sm:text-[30px]">
                      <img
                        src={`https://flagcdn.com/w80/${activeInnings === 1 ? 'in' : 'au'}.png`}
                        alt={`${activeTeamName} flag`}
                        className="h-[22px] w-[33px] rounded-[3px] border border-white/30 object-cover shadow-sm"
                      />
                      <span>
                        {activeShort} {scorecard ? `${scorecard.runs} - ${scorecard.wickets}` : '0 - 0'}{' '}
                        ({scorecard?.overs ?? '0.0'})
                      </span>
                    </span>
                    <span className="text-[12px] text-sky-100">
                      <strong className="font-semibold text-white">CRR:</strong>{' '}
                      <span className="tabular-nums">{scorecard ? scorecard.runRate.toFixed(2) : '0.00'}</span>
                    </span>
                    {reqRate && (
                      <span className="text-[12px] text-sky-100">
                        <strong className="font-semibold text-white">REQ:</strong>{' '}
                        <span className="tabular-nums">{reqRate}</span>
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-[13px] font-medium text-white/95">
                    {(() => {
                      if (match?.status === 'completed' && inn1 && scorecard) {
                        const wkLeft = Math.max(0, 10 - scorecard.wickets);
                        if (scorecard.target != null && scorecard.runs >= scorecard.target) {
                          return `${teamB} won by ${wkLeft} wicket${wkLeft === 1 ? '' : 's'} — next match starting shortly…`;
                        }
                        if (scorecard.runs < inn1.runs) {
                          const runDiff = inn1.runs - scorecard.runs;
                          return `${teamA} won by ${runDiff} run${runDiff === 1 ? '' : 's'} — next match starting shortly…`;
                        }
                        return 'Match Tied! — next match starting shortly…';
                      }
                      if (match?.status === 'innings_break' && inn1) {
                        return `Innings Break • ${teamB} need ${inn1.runs + 1} runs in ${maxLegalBalls} balls`;
                      }
                      if (runsNeeded != null && ballsRemaining > 0) {
                        return `${activeTeamName} need ${runsNeeded} runs in ${ballsRemaining} balls`;
                      }
                      if (runsNeeded === 0) {
                        const wkLeft = Math.max(0, 10 - (scorecard?.wickets ?? 0));
                        return `${activeTeamName} won by ${wkLeft} wicket${wkLeft === 1 ? '' : 's'}!`;
                      }
                      return `${activeTeamName} batting • Innings ${activeInnings} live`;
                    })()}
                  </p>
                </div>

                {/* White 2-Column Live Mini-Tables */}
                <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-12">
                  <div className="md:col-span-8 space-y-2">
                    {/* Batters Table */}
                    <table className="w-full text-left text-[12px]">
                      <thead className="bg-[#f0f1f0] text-[11px] font-semibold text-slate-600">
                        <tr>
                          <th className="px-2.5 py-1.5">Batter</th>
                          <th className="px-2 py-1.5 text-right">R</th>
                          <th className="px-2 py-1.5 text-right">B</th>
                          <th className="px-2 py-1.5 text-right">4s</th>
                          <th className="px-2 py-1.5 text-right">6s</th>
                          <th className="px-2.5 py-1.5 text-right">SR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {displayBatters.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-2.5 py-2 text-slate-400">
                              Waiting for opening delivery…
                            </td>
                          </tr>
                        ) : (
                          displayBatters.map((b, i) => (
                            <tr key={b.name}>
                              <td className="px-2.5 py-1.5 font-medium text-[#1866db]">
                                {b.name} {i === 0 ? '*' : ''}
                              </td>
                              <td className="px-2 py-1.5 text-right font-bold tabular-nums text-slate-900">
                                {b.runs}
                              </td>
                              <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">
                                {b.balls}
                              </td>
                              <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">
                                {b.fours}
                              </td>
                              <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">
                                {b.sixes}
                              </td>
                              <td className="px-2.5 py-1.5 text-right tabular-nums text-slate-600">
                                {b.strikeRate.toFixed(2)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>

                    {/* Bowlers Table */}
                    <table className="w-full text-left text-[12px]">
                      <thead className="bg-[#f0f1f0] text-[11px] font-semibold text-slate-600">
                        <tr>
                          <th className="px-2.5 py-1.5">Bowler</th>
                          <th className="px-2 py-1.5 text-right">O</th>
                          <th className="px-2 py-1.5 text-right">R</th>
                          <th className="px-2 py-1.5 text-right">W</th>
                          <th className="px-2.5 py-1.5 text-right">ECO</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {displayBowlers.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-2.5 py-2 text-slate-400">
                              —
                            </td>
                          </tr>
                        ) : (
                          displayBowlers.map((bw, i) => (
                            <tr key={bw.name}>
                              <td className="px-2.5 py-1.5 font-medium text-[#1866db]">
                                {bw.name} {i === 0 ? '*' : ''}
                              </td>
                              <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">
                                {bw.overs}
                              </td>
                              <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">
                                {bw.runs}
                              </td>
                              <td className="px-2 py-1.5 text-right font-bold tabular-nums text-slate-900">
                                {bw.wickets}
                              </td>
                              <td className="px-2.5 py-1.5 text-right tabular-nums text-slate-600">
                                {bw.economy.toFixed(2)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Key Stats Box */}
                  <div className="md:col-span-4 rounded border border-slate-100 bg-slate-50/70">
                    <div className="bg-[#f0f1f0] px-3 py-1.5 text-[11px] font-semibold text-slate-600">
                      Key Stats
                    </div>
                    <div className="space-y-2 p-3 text-[12px]">
                      <div>
                        <span className="font-semibold text-slate-800">Last Wkt: </span>
                        <span className="text-slate-600">
                          {lastWicket
                            ? `${lastWicket.striker} (${lastWicket.wicketType ?? 'out'}) in ${lastWicket.over}.${lastWicket.ballInOver} ov.`
                            : 'None yet'}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-800">Overs Left: </span>
                        <span className="tabular-nums text-slate-600">
                          {Math.floor(ballsRemaining / 6)}.{ballsRemaining % 6} ({ballsRemaining} balls)
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-800">Target: </span>
                        <span className="tabular-nums text-slate-600">
                          {scorecard?.target != null ? `${scorecard.target} runs` : '1st Innings'}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-800">Toss: </span>
                        <span className="text-slate-600">{teamA} (Batting)</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Recent + Win Probability Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-2.5 text-[12px]">
                  <div className="flex items-center gap-2 overflow-x-auto">
                    <button
                      onClick={() => onTabChange('chat')}
                      className="shrink-0 font-medium text-[#1866db] hover:underline"
                    >
                      Have Your Say
                    </button>
                    <span className="text-slate-300">|</span>
                    <span className="shrink-0 text-slate-600">Recent :</span>
                    {recentBalls.map((b) => (
                      <span
                        key={b.seq}
                        className={`font-semibold tabular-nums ${
                          b.isWicket
                            ? 'text-rose-600'
                            : b.runsBat === 6
                              ? 'text-[#009270]'
                              : b.runsBat === 4
                                ? 'text-[#1866db]'
                                : 'text-slate-700'
                        }`}
                      >
                        {b.isWicket ? 'W' : b.extraType === 'wide' ? 'Wd' : b.extraType === 'noball' ? 'Nb' : b.runsTotal}
                      </span>
                    ))}
                  </div>

                  {/* Win Probability Mini Bar */}
                  <div className="flex items-center gap-2 text-[11px] font-semibold">
                    <span className="text-slate-700">{activeShort}</span>
                    <span className="tabular-nums text-slate-900">{chasingPct}%</span>
                    <div className="flex h-2 w-24 overflow-hidden rounded-full bg-slate-200">
                      <div className="bg-sky-500" style={{ width: `${chasingPct}%` }} />
                      <div className="bg-[#009270]" style={{ width: `${defendingPct}%` }} />
                    </div>
                    <span className="tabular-nums text-slate-900">{defendingPct}%</span>
                    <span className="text-slate-700">{activeInnings === 1 ? shortB : shortA}</span>
                  </div>
                </div>
              </section>

              {/* Quick Sub-Action Pill Row */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['scorecard', 'Scorecard', ClipboardList],
                    ['overs', 'Overs', Activity],
                    ['points', 'Points Table', Table2],
                    ['squads', 'Squads', Users],
                  ] as const
                ).map(([tabId, label, Icon]) => (
                  <button
                    key={tabId}
                    onClick={() => onTabChange(tabId)}
                    className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-white px-3.5 py-1.5 text-[12px] font-medium text-slate-700 shadow-sm hover:border-[#009270] hover:text-[#009270]"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <BallFeed balls={balls} summaries={summaries} loading={loading} />
            </>
          )}

          {/* ================= INFO TAB ================= */}
          {activeTab === 'info' && (
            <section className="overflow-hidden rounded border border-slate-200 bg-white">
              <div className="bg-[#f0f1f0] px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                Match Info
              </div>
              <dl className="divide-y divide-slate-100 text-[13px]">
                {[
                  ['Match', `${teamA} vs ${teamB}, Live T20 Demo`],
                  ['Series', 'Krikbuzz Live Trophy'],
                  ['Format', 'T20'],
                  ['Overs', String(match?.oversLimit ?? 5)],
                  ['Toss', `${teamA} won the toss and opted to bat first`],
                  ['Status', match?.status === 'innings_break' ? 'Innings Break' : match?.status === 'completed' ? 'Completed' : 'Live'],
                  ['Venue', 'Krikbuzz Live Demo Arena'],
                  ['Latest Delivery', latestBall ? `Over ${latestBall.over}.${latestBall.ballInOver} (#${latestBall.seq})` : 'Pending'],
                ].map(([label, val]) => (
                  <div key={label} className="grid grid-cols-3 gap-2 px-4 py-2.5">
                    <dt className="font-semibold text-slate-500">{label}</dt>
                    <dd className="col-span-2 text-slate-900">{val}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* ================= SCORECARD TAB ================= */}
          {activeTab === 'scorecard' && (
            <ScorecardPanel balls={balls} scorecard={scorecard} match={match} />
          )}

          {/* ================= SQUADS TAB ================= */}
          {activeTab === 'squads' && <SquadsPanel teamA={teamA} teamB={teamB} />}

          {/* ================= POINTS TABLE TAB ================= */}
          {activeTab === 'points' && (
            <section className="overflow-hidden rounded border border-slate-200 bg-white">
              <div className="bg-[#009270] px-4 py-2 text-xs font-bold text-white">
                Krikbuzz Live Trophy — Points Table
              </div>
              <table className="w-full text-left text-[12px]">
                <thead className="bg-[#f0f1f0] text-[11px] font-semibold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-2">Team</th>
                    <th className="px-2 py-2 text-right">M</th>
                    <th className="px-2 py-2 text-right">W</th>
                    <th className="px-2 py-2 text-right">L</th>
                    <th className="px-2 py-2 text-right">Pts</th>
                    <th className="px-4 py-2 text-right">NRR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[
                    { team: 'India', code: 'in', m: 3, w: 3, l: 0, pts: 6, nrr: '+1.842' },
                    { team: 'Australia', code: 'au', m: 3, w: 2, l: 1, pts: 4, nrr: '+0.615' },
                    { team: 'South Africa', code: 'za', m: 3, w: 1, l: 2, pts: 2, nrr: '-0.410' },
                    { team: 'Sri Lanka', code: 'lk', m: 3, w: 0, l: 3, pts: 0, nrr: '-1.520' },
                  ].map((r) => (
                    <tr key={r.team}>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        <span className="flex items-center gap-2.5">
                          <img
                            src={`https://flagcdn.com/w40/${r.code}.png`}
                            alt={`${r.team} flag`}
                            className="h-[14px] w-[21px] rounded-[2px] border border-slate-200 object-cover"
                          />
                          {r.team}
                        </span>
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{r.m}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{r.w}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{r.l}</td>
                      <td className="px-2 py-2.5 text-right font-bold tabular-nums text-[#009270]">{r.pts}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{r.nrr}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* ================= OVERS TAB ================= */}
          {activeTab === 'overs' && (
            <OversPanel balls={balls} scorecard={scorecard} match={match} />
          )}

          {/* ================= HIGHLIGHTS TAB ================= */}
          {activeTab === 'highlights' && (
            <section className="space-y-2.5">
              {summaries.length === 0 ? (
                <div className="rounded border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                  AI innings highlights appear automatically once an innings finishes.
                </div>
              ) : (
                summaries.map((sum) => (
                  <article key={sum.innings} className="rounded border border-emerald-200 bg-white p-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#009270]">
                      Innings {sum.innings} Summary · 3 AI Highlights
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-800">{sum.summary}</p>
                    <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-slate-700">
                      {sum.highlights.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  </article>
                ))
              )}
            </section>
          )}

          {activeTab === 'predictions' && (
            <PredictionsPanel
              match={match}
              leaderboard={leaderboard}
              user={user}
              onRequireAuth={onRequireAuth}
            />
          )}

          {activeTab === 'chat' && (
            <ChatPanel
              matchId={matchId}
              messages={chat}
              user={user}
              onRequireAuth={onRequireAuth}
            />
          )}

          {activeTab === 'ask' && <AskMatchPanel matchId={matchId} />}
        </div>

        {/* Right Sidebar */}
        <aside className="lg:col-span-4 space-y-2.5">
          {activeTab !== 'predictions' && (
            <PredictionsPanel
              match={match}
              leaderboard={leaderboard}
              user={user}
              onRequireAuth={onRequireAuth}
            />
          )}
          {activeTab !== 'ask' && <AskMatchPanel matchId={matchId} />}
          {activeTab !== 'chat' && (
            <ChatPanel
              matchId={matchId}
              messages={chat}
              user={user}
              onRequireAuth={onRequireAuth}
            />
          )}
        </aside>
      </div>
    </div>
  );
}
