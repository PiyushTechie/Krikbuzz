import type { Ball, MatchSummary, Scorecard, User } from '@krikbuzz/shared';
import type { ConnectionState } from '../hooks/useMatchStream';

export type MatchTab = 'commentary' | 'scorecard' | 'predictions' | 'chat' | 'ask';

interface Props {
  match: MatchSummary | null;
  scorecard: Scorecard | null;
  balls: Ball[];
  connState: ConnectionState;
  lastSeq: number;
  cachedAt: string | null;
  user: User | null;
  activeTab: MatchTab;
  onTabChange: (tab: MatchTab) => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

const BADGE_STYLES: Record<ConnectionState, { dot: string; label: string }> = {
  live: { dot: 'bg-emerald-300 animate-pulse', label: 'LIVE' },
  connecting: { dot: 'bg-amber-300 animate-pulse', label: 'CONNECTING' },
  reconnecting: { dot: 'bg-amber-300 animate-pulse', label: 'RECONNECTING' },
  offline: { dot: 'bg-rose-300', label: 'OFFLINE' },
};

const MATCH_TABS: Array<{ id: MatchTab; label: string }> = [
  { id: 'commentary', label: 'Commentary' },
  { id: 'scorecard', label: 'Scorecard' },
  { id: 'predictions', label: 'Predictions' },
  { id: 'chat', label: 'Fan Chat' },
  { id: 'ask', label: 'Ask AI' },
];

function recentChipClass(ball: Ball): string {
  if (ball.isWicket) return 'bg-rose-600 text-white border-rose-600';
  if (ball.extraType === 'wide' || ball.extraType === 'noball')
    return 'bg-amber-100 text-amber-900 border-amber-300';
  if (ball.runsBat === 6) return 'bg-[#009270] text-white border-[#009270]';
  if (ball.runsBat === 4) return 'bg-sky-600 text-white border-sky-600';
  if (ball.runsTotal === 0) return 'bg-slate-100 text-slate-600 border-slate-300';
  return 'bg-slate-800 text-white border-slate-800';
}

function recentChipLabel(ball: Ball): string {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'wide') return 'WD';
  if (ball.extraType === 'noball') return 'NB';
  if (ball.runsTotal === 0) return '•';
  return String(ball.runsTotal);
}

/**
 * Global site top bar + dark match ticker (no duplicated match tabs here!)
 */
export function GlobalNavbar({
  match,
  scorecard,
  connState,
  lastSeq,
  user,
  onHome,
  onOpenAuth,
  onLogout,
}: Pick<
  Props,
  'match' | 'scorecard' | 'connState' | 'lastSeq' | 'user' | 'onOpenAuth' | 'onLogout'
> & { onHome: () => void }) {
  const badge = BADGE_STYLES[connState];
  const activeTeam =
    match && scorecard
      ? scorecard.currentInnings === 1
        ? match.teamA
        : match.teamB
      : 'India';
  const shortTeam = activeTeam.slice(0, 3).toUpperCase();

  return (
    <header className="sticky top-0 z-30 shadow-sm">
      {/* Global emerald brand bar */}
      <div className="bg-[#009270] text-white">
        <div className="mx-auto flex h-12 max-w-[1060px] items-center justify-between px-4">
          <div className="flex items-center gap-7">
            <button
              onClick={onHome}
              className="font-display flex items-center gap-1.5 text-xl font-bold tracking-tight text-white"
            >
              <span>krikbuzz</span>
              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-widest">
                live
              </span>
            </button>

            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-6 text-[13px] font-medium text-white/90"
            >
              <button onClick={onHome} className="hover:text-white font-semibold">
                Live Scores
              </button>
              <span className="cursor-default text-white/75">Series</span>
              <span className="cursor-default text-white/75">Teams</span>
              <span className="cursor-default text-white/75">Rankings</span>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <span
              className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white"
              role="status"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
              {badge.label}
            </span>

            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline text-xs font-medium text-emerald-50">
                  {user.name}
                </span>
                <button
                  onClick={onLogout}
                  className="rounded border border-white/40 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/15"
                >
                  Log out
                </button>
              </div>
            ) : (
              <button
                onClick={onOpenAuth}
                className="rounded bg-white px-3 py-1 text-xs font-bold text-[#007a5e] hover:bg-emerald-50"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Dark slim match strip */}
      <div className="bg-[#3d3d3d] text-white">
        <div className="mx-auto flex max-w-[1060px] items-center justify-between gap-3 px-4 py-1.5 text-[11px]">
          <div className="flex items-center gap-3 overflow-x-auto whitespace-nowrap">
            <span className="rounded bg-[#252525] px-2 py-0.5 text-[10px] font-bold tracking-wider text-slate-200">
              MATCHES
            </span>
            <button onClick={onHome} className="font-semibold text-white hover:underline">
              {match
                ? `${match.teamA.slice(0, 3).toUpperCase()} vs ${match.teamB.slice(0, 3).toUpperCase()}`
                : 'IND vs AUS'}
              <span className="ml-1.5 font-display font-bold tabular-nums text-emerald-300">
                {shortTeam} {scorecard ? `${scorecard.runs}/${scorecard.wickets}` : '0/0'} ({scorecard?.overs ?? '0.0'})
              </span>
            </button>
            <span className="text-white/40">|</span>
            <span className="text-slate-300">Live T20 Demo</span>
          </div>
          <span className="hidden sm:inline text-[10px] tabular-nums text-slate-300">
            Ball #{lastSeq}
          </span>
        </div>
      </div>
    </header>
  );
}

/**
 * White Match Centre Card Header with strong Cricbuzz visual hierarchy
 * and the single set of underline match tabs.
 */
export function MatchHeroCard({
  match,
  scorecard,
  balls,
  connState,
  cachedAt,
  activeTab,
  onTabChange,
}: Pick<
  Props,
  'match' | 'scorecard' | 'balls' | 'connState' | 'cachedAt' | 'activeTab' | 'onTabChange'
>) {
  const activeTeam =
    match && scorecard
      ? scorecard.currentInnings === 1
        ? match.teamA
        : match.teamB
      : 'India';
  const shortTeam = activeTeam.slice(0, 3).toUpperCase();
  const latestBall = balls.length > 0 ? balls[balls.length - 1] : null;
  const recentBalls = balls.slice(-10);

  return (
    <section className="rounded-t border border-slate-200 bg-white px-5 pt-4 shadow-sm">
      {/* Row 1: Match Title & Meta */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="font-display text-lg font-bold leading-snug text-slate-900 sm:text-xl">
            {match?.title ?? 'India vs Australia · Live T20 Demo'}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">Series:</span> Krikbuzz Demo Trophy
            <span className="mx-2 text-slate-300">•</span>
            <span className="font-semibold text-slate-700">Format:</span> T20
            <span className="mx-2 text-slate-300">•</span>
            <span className="font-semibold text-slate-700">Overs:</span> {match?.oversLimit ?? 5}
            <span className="mx-2 text-slate-300">•</span>
            <span className="font-semibold text-slate-700">Innings:</span> {scorecard?.currentInnings ?? 1}
          </p>
        </div>
        <span className="rounded bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#007a5e] border border-emerald-200">
          {match?.status === 'innings_break'
            ? 'Innings Break'
            : match?.status === 'completed'
              ? 'Match Completed'
              : 'Live In Progress'}
        </span>
      </div>

      {/* Row 2: Hero Score Block */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-t border-slate-100 pt-3.5">
        <div aria-live="polite">
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-3xl font-bold tracking-tight tabular-nums text-slate-900 sm:text-4xl">
              {shortTeam} {scorecard ? `${scorecard.runs}/${scorecard.wickets}` : '0/0'}
            </span>
            <span className="font-display text-lg font-medium tabular-nums text-slate-500">
              ({scorecard?.overs ?? '0.0'})
            </span>
          </div>
          {scorecard?.target != null && (
            <p className="mt-1 text-xs font-semibold text-amber-700">
              Target: {scorecard.target} runs
            </p>
          )}
        </div>

        <div className="flex items-center gap-5 text-xs">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Run Rate
            </p>
            <p className="font-display text-base font-bold tabular-nums text-slate-900">
              {scorecard ? scorecard.runRate.toFixed(2) : '0.00'}
            </p>
          </div>
          {latestBall && (
            <div className="hidden sm:block border-l border-slate-200 pl-5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                On Strike / Bowler
              </p>
              <p className="text-xs font-semibold text-slate-800">
                {latestBall.striker}{' '}
                <span className="font-normal text-slate-400">vs</span>{' '}
                {latestBall.bowler}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Recent Balls Strip */}
      {recentBalls.length > 0 && (
        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1">
          <span className="mr-1 shrink-0 text-[11px] font-semibold text-slate-500">
            Recent:
          </span>
          {recentBalls.map((ball) => (
            <span
              key={ball.seq}
              title={`${ball.over}.${ball.ballInOver} ${ball.bowler} to ${ball.striker}`}
              className={`inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border px-1 text-[10px] font-bold tabular-nums ${recentChipClass(ball)}`}
            >
              {recentChipLabel(ball)}
            </span>
          ))}
        </div>
      )}

      {connState === 'offline' && cachedAt && (
        <p className="mt-2.5 rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
          Offline mode — showing cached scorecard from {new Date(cachedAt).toLocaleTimeString()}.
        </p>
      )}

      {/* Row 4: Single Match Tabs Bar */}
      <div
        role="tablist"
        aria-label="Match sections"
        className="mt-3 flex items-center gap-6 overflow-x-auto border-t border-slate-200 text-[13px] font-medium"
      >
        {MATCH_TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={activeTab === t.id}
            onClick={() => onTabChange(t.id)}
            className={`shrink-0 border-b-[3px] py-2.5 transition focus:outline-none ${
              activeTab === t.id
                ? 'border-[#009270] font-bold text-[#009270]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
    </section>
  );
}
