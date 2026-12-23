import type { Ball, MatchSummary, Scorecard, User } from '@krikbuzz/shared';
import { useEffect, useState } from 'react';
import type { ConnectionState } from '../hooks/useMatchStream';
import {
  disableWicketAlerts,
  enableWicketAlerts,
  isWicketAlertsEnabled,
} from '../lib/push';

export type AppView = 'home' | 'match';
export type MatchTab =
  | 'info'
  | 'commentary'
  | 'scorecard'
  | 'squads'
  | 'points'
  | 'overs'
  | 'highlights'
  | 'predictions'
  | 'chat'
  | 'ask';

interface Props {
  view: AppView;
  match: MatchSummary | null;
  scorecard: Scorecard | null;
  balls: Ball[];
  connState: ConnectionState;
  lastSeq: number;
  cachedAt: string | null;
  user: User | null;
  activeTab: MatchTab;
  onGoHome: () => void;
  onOpenMatch: (tab?: MatchTab) => void;
  onTabChange: (tab: MatchTab) => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

const BADGE_DOT: Record<ConnectionState, string> = {
  live: 'bg-emerald-300 animate-pulse',
  connecting: 'bg-amber-300 animate-pulse',
  reconnecting: 'bg-amber-300 animate-pulse',
  offline: 'bg-rose-300',
};

const QUICK_ACCESS_ITEMS: Array<{ id: MatchTab; label: string; icon: string }> = [
  { id: 'commentary', label: 'India - Men (Live)', icon: '🏏' },
  { id: 'scorecard', label: 'Full Scorecard', icon: '📋' },
  { id: 'predictions', label: 'Predictions', icon: '🎯' },
  { id: 'chat', label: 'Fan Chat', icon: '💬' },
  { id: 'ask', label: 'Ask Match AI', icon: '✨' },
];

export function CricbuzzHeader({
  view,
  match,
  scorecard,
  balls,
  connState,
  lastSeq,
  cachedAt,
  user,
  activeTab,
  onGoHome,
  onOpenMatch,
  onTabChange,
  onOpenAuth,
  onLogout,
}: Props) {
  const [alertsState, setAlertsState] = useState<'idle' | 'on' | 'info'>('idle');
  const [alertsMsg, setAlertsMsg] = useState<string | null>(null);

  const teamA = match?.teamA ?? 'India';
  const teamB = match?.teamB ?? 'Australia';
  const shortA = teamA.slice(0, 3).toUpperCase();
  const shortB = teamB.slice(0, 3).toUpperCase();
  const inn1 = scorecard?.innings.find((i) => i.innings === 1);
  const inn2 = scorecard?.innings.find((i) => i.innings === 2);
  const activeScoreLabel = scorecard
    ? `${scorecard.runs}-${scorecard.wickets} (${scorecard.overs})`
    : '0-0 (0.0)';
  const latestBall = balls.length > 0 ? balls[balls.length - 1] : null;

  useEffect(() => {
    void isWicketAlertsEnabled().then((enabled) => {
      if (enabled) setAlertsState('on');
    });
  }, []);

  const handleToggleAlerts = async () => {
    if (alertsState === 'on') {
      const res = await disableWicketAlerts();
      if (res.ok) {
        setAlertsState('idle');
        setAlertsMsg(res.message);
        setTimeout(() => setAlertsMsg(null), 3000);
      } else {
        setAlertsMsg(res.message);
      }
      return;
    }

    const res = await enableWicketAlerts();
    setAlertsState(res.ok ? 'on' : 'info');
    setAlertsMsg(res.message);
    if (!res.ok) setTimeout(() => setAlertsMsg(null), 5000);
  };

  return (
    <div className="mx-auto max-w-[1000px]">
      {/* 1. Classic Cricbuzz Emerald Global Navbar */}
      <header className="bg-[#009270] text-white">
        <div className="flex h-[50px] items-center justify-between px-4">
          <div className="flex items-center gap-5 min-w-0">
            <button
              onClick={onGoHome}
              className="shrink-0 text-[22px] font-bold lowercase leading-none tracking-tight text-white"
            >
              krikbuzz
            </button>

            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-4 text-[13px] font-medium text-white/95"
            >
              <button onClick={() => onOpenMatch('commentary')} className="hover:text-white/80">
                Live Scores
              </button>
              <button onClick={() => onOpenMatch('scorecard')} className="hover:text-white/80">
                Scorecard
              </button>
              <button onClick={() => onOpenMatch('predictions')} className="hover:text-white/80">
                Predictions
              </button>
              <button onClick={() => onOpenMatch('chat')} className="hover:text-white/80">
                Fan Chat
              </button>
              <button onClick={() => onOpenMatch('ask')} className="hover:text-white/80">
                Ask AI
              </button>
              <span className="cursor-default text-white/80">Series ▾</span>
              <span className="cursor-default text-white/80">Teams ▾</span>
              <span className="cursor-default text-white/80">Rankings ▾</span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleToggleAlerts()}
              title={alertsState === 'on' ? 'Click to turn off Wicket Alerts' : 'Enable Wicket Push Alerts'}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12px] font-semibold text-slate-800 hover:bg-emerald-50"
            >
              {alertsState === 'on' ? (
                <>
                  <img
                    src="/notification.gif"
                    alt="Notifications on"
                    className="h-4 w-4 rounded-full object-cover"
                  />
                  <span>Alerts On</span>
                </>
              ) : (
                <span>Wicket Alerts</span>
              )}
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white/90 bg-white/20 text-[11px] font-bold uppercase text-white">
                  {user.name.slice(0, 1)}
                </div>
                <span className="hidden md:inline text-xs font-semibold text-white">
                  {user.name.split(' ')[0]}
                </span>
                <button
                  onClick={onLogout}
                  className="rounded border border-white/50 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
                >
                  Log out
                </button>
              </div>
            ) : (
              <button
                onClick={onOpenAuth}
                aria-label="Sign in"
                title="Sign in"
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white/90 text-white hover:bg-white/15"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </button>
            )}
          </div>
        </div>

        {/* 2. Dark Charcoal Match Bar (#4a4a4a) */}
        <div className="flex h-[36px] items-center justify-between bg-[#4a4a4a] text-[12px]">
          <div className="flex h-full items-center overflow-x-auto whitespace-nowrap">
            <span className="flex h-full items-center bg-[#333333] px-3.5 text-[11px] font-semibold tracking-wider text-white">
              MATCHES
            </span>
            <button
              onClick={() => onOpenMatch('commentary')}
              className="flex h-full items-center px-3.5 font-medium text-white hover:bg-[#3e3e3e]"
            >
              <span className={`mr-1.5 h-1.5 w-1.5 rounded-full ${BADGE_DOT[connState]}`} />
              {shortA} vs {shortB} - {connState === 'live' ? 'Live' : connState}
            </button>
            <span className="h-3.5 w-px bg-white/15" />
            <span className="flex h-full items-center px-3.5 text-slate-200">
              SL vs IND - IND won
            </span>
            <span className="hidden sm:block h-3.5 w-px bg-white/15" />
            <span className="hidden sm:flex h-full items-center px-3.5 text-slate-200">
              INDW vs RSAW - INDW won
            </span>
            <span className="hidden md:block h-3.5 w-px bg-white/15" />
            <span className="hidden md:flex h-full items-center px-3.5 text-slate-200">
              BANW vs NZW - NZW won
            </span>
          </div>
          <span className="shrink-0 px-3 text-[11px] font-semibold text-white">
            ALL <span className="text-[9px]">▾</span>
          </span>
        </div>
      </header>

      {alertsMsg && alertsState === 'info' && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-[11px] text-amber-900">
          {alertsMsg}
        </div>
      )}

      {/* 3. Horizontal Score Cards Strip (Homepage only — match detail page has its own hero!) */}
      {view === 'home' && (<>
      <div className="relative mt-2.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Card 1: LIVE Match — click anywhere to open Live Match Centre */}
          <article
            onClick={() => onOpenMatch('commentary')}
            className="flex cursor-pointer flex-col justify-between overflow-hidden rounded border border-slate-200 bg-white transition hover:border-[#009270]/50"
          >
            <div className="p-3">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span className="truncate">Live Demo • T20 Match Centre</span>
                <span className="shrink-0 rounded-full bg-[#d0021b] px-1.5 py-0.5 text-[9px] font-bold text-white">
                  LIVE
                </span>
              </div>
              <div className="mt-2 space-y-1.5">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="flex items-center gap-2 font-semibold text-slate-800">
                    <img
                      src="https://flagcdn.com/w40/in.png"
                      alt="India flag"
                      className="h-[14px] w-[21px] rounded-[2px] border border-slate-200 object-cover"
                    />
                    {shortA}
                  </span>
                  <span className="font-bold tabular-nums text-slate-900">
                    {inn1 ? `${inn1.runs}-${inn1.wickets} (${inn1.overs})` : activeScoreLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="flex items-center gap-2 font-semibold text-slate-800">
                    <img
                      src="https://flagcdn.com/w40/au.png"
                      alt="Australia flag"
                      className="h-[14px] w-[21px] rounded-[2px] border border-slate-200 object-cover"
                    />
                    {shortB}
                  </span>
                  <span className="font-bold tabular-nums text-slate-900">
                    {inn2 ? `${inn2.runs}-${inn2.wickets} (${inn2.overs})` : 'Yet to bat'}
                  </span>
                </div>
              </div>
              <p className="mt-2.5 truncate text-[11px] font-medium text-[#d0021b]">
                {scorecard?.target != null
                  ? `Target ${scorecard.target} · CRR ${scorecard.runRate.toFixed(2)}`
                  : latestBall
                    ? `Over ${latestBall.over}.${latestBall.ballInOver} · CRR ${scorecard ? scorecard.runRate.toFixed(2) : '0.00'}`
                    : 'Match in progress'}
              </p>
            </div>
            <div
              className="flex items-center justify-end gap-3 bg-[#f0f0f0] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600"
              onClick={(e) => e.stopPropagation()}
            >
              <button onClick={() => onOpenMatch('commentary')} className="hover:text-[#009270]">
                Commentary
              </button>
              <button onClick={() => onOpenMatch('scorecard')} className="hover:text-[#009270]">
                Scorecard
              </button>
            </div>
          </article>

          {/* Card 2: Companion Match Card */}
          <article className="hidden sm:flex flex-col justify-between overflow-hidden rounded border border-slate-200 bg-white">
            <div className="p-3">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span className="truncate">1st T20I • Sri Lanka Tour</span>
                <span className="shrink-0 rounded-full bg-[#4a4a4a] px-2 py-0.5 text-[9px] font-bold text-white">
                  T20
                </span>
              </div>
              <div className="mt-2 space-y-1.5">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="flex items-center gap-2 font-medium text-slate-600">
                    <img
                      src="https://flagcdn.com/w40/lk.png"
                      alt="Sri Lanka flag"
                      className="h-[14px] w-[21px] rounded-[2px] border border-slate-200 object-cover"
                    />
                    SL
                  </span>
                  <span className="font-medium tabular-nums text-slate-600">168-8 (20)</span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="flex items-center gap-2 font-bold text-slate-900">
                    <img
                      src="https://flagcdn.com/w40/in.png"
                      alt="India flag"
                      className="h-[14px] w-[21px] rounded-[2px] border border-slate-200 object-cover"
                    />
                    IND
                  </span>
                  <span className="font-bold tabular-nums text-slate-900">169-5 (16.3)</span>
                </div>
              </div>
              <p className="mt-2.5 truncate text-[11px] font-medium text-[#1866db]">
                India won by 5 wkts
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 bg-[#f0f0f0] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
              <button onClick={() => onOpenMatch('predictions')} className="hover:text-[#009270]">
                Points Table
              </button>
              <button onClick={() => onOpenMatch('scorecard')} className="hover:text-[#009270]">
                Schedule
              </button>
            </div>
          </article>

          {/* Card 3: Companion Match Card */}
          <article className="hidden lg:flex flex-col justify-between overflow-hidden rounded border border-slate-200 bg-white">
            <div className="p-3">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span className="truncate">3rd ODI • Women&apos;s Tour</span>
                <span className="shrink-0 rounded-full bg-[#1866db] px-2 py-0.5 text-[9px] font-bold text-white">
                  ODI
                </span>
              </div>
              <div className="mt-2 space-y-1.5">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="flex items-center gap-2 font-bold text-slate-900">
                    <img
                      src="https://flagcdn.com/w40/in.png"
                      alt="India flag"
                      className="h-[14px] w-[21px] rounded-[2px] border border-slate-200 object-cover"
                    />
                    INDW
                  </span>
                  <span className="font-bold tabular-nums text-slate-900">378-5 (50)</span>
                </div>
                <div className="flex items-center justify-between text-[13px]">
                  <span className="flex items-center gap-2 font-medium text-slate-600">
                    <img
                      src="https://flagcdn.com/w40/za.png"
                      alt="South Africa flag"
                      className="h-[14px] w-[21px] rounded-[2px] border border-slate-200 object-cover"
                    />
                    RSAW
                  </span>
                  <span className="font-medium tabular-nums text-slate-600">224 (38.3)</span>
                </div>
              </div>
              <p className="mt-2.5 truncate text-[11px] font-medium text-[#1866db]">
                India Women won by 154 runs
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 bg-[#f0f0f0] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
              <button onClick={() => onOpenMatch('ask')} className="hover:text-[#009270]">
                Ask AI
              </button>
              <button onClick={() => onOpenMatch('chat')} className="hover:text-[#009270]">
                Fan Chat
              </button>
            </div>
          </article>

          {/* Card 4: Predictions Promo Card */}
          <article className="hidden lg:flex flex-col justify-between overflow-hidden rounded border border-slate-200 bg-white">
            <div className="flex h-full flex-col justify-between bg-gradient-to-br from-[#005f4a] to-[#009270] p-3 text-white">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-100">
                  Krikbuzz Live Game
                </p>
                <p className="mt-1 text-[15px] font-bold leading-tight">
                  Predict Next Over Runs & Win
                </p>
                <p className="mt-1 text-[11px] text-emerald-100">
                  Exact 10 pts · Adjacent 3 pts · Live leaderboard
                </p>
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="tabular-nums text-emerald-100">Live Match</span>
                <button
                  onClick={() => onOpenMatch('predictions')}
                  className="rounded bg-white px-2.5 py-1 text-[10px] font-bold text-[#007a5e] hover:bg-emerald-50"
                >
                  Play Now
                </button>
              </div>
            </div>
          </article>
        </div>

        <button
          type="button"
          onClick={() => onOpenMatch('commentary')}
          aria-label="Open live match centre"
          className="hidden lg:flex absolute -right-3 top-1/2 h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[#009270] text-lg font-bold text-white shadow-md hover:bg-[#007a5e]"
        >
          ›
        </button>
      </div>

      {/* 4. Quick Access Strip (Homepage only) */}
      <div className="mt-2.5 flex flex-wrap items-center gap-2.5 rounded border border-slate-200 bg-white px-4 py-2.5">
        <span className="mr-1 text-[14px] font-bold text-slate-900">Quick Access</span>
        {QUICK_ACCESS_ITEMS.map((item) => (
          <button
            key={item.id}
            onClick={() => (view === 'match' ? onTabChange(item.id) : onOpenMatch(item.id))}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[12px] font-medium transition ${
              view === 'match' && activeTab === item.id
                ? 'bg-[#009270] text-white'
                : 'bg-[#f0f1f0] text-slate-800 hover:bg-slate-200'
            }`}
          >
            <span className="text-[11px]">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
        {view === 'match' && (
          <span className="ml-auto hidden text-[11px] tabular-nums text-slate-400 sm:inline">
            seq #{lastSeq}
          </span>
        )}
      </div>
      </>)}

      {/* Offline Banner only when actually offline */}
      {connState === 'offline' && cachedAt && (
        <div className="mt-2.5 rounded border border-rose-200 bg-rose-50 px-4 py-2.5 text-[12px] text-rose-800">
          <strong>OFFLINE:</strong> Showing cached scorecard from{' '}
          {new Date(cachedAt).toLocaleTimeString()}. Missed balls will replay automatically when back online.
        </div>
      )}
    </div>
  );
}
