import type { User } from '@krikbuzz/shared';
import { useEffect, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { MatchDetailView } from './components/MatchDetailView';
import { PredictionsPanel } from './components/PredictionsPanel';
import {
  CricbuzzHeader,
  type AppView,
  type MatchTab,
} from './components/ScoreboardHeader';
import { useMatchStream } from './hooks/useMatchStream';
import { clearAuth, getStoredUser } from './lib/api';

const MATCH_ID = 'demo';

interface NewsArticle {
  title: string;
  link: string;
  pubDate: string;
  source: string;
}

function formatTimeAgo(dateStr: string): string {
  const ts = Date.parse(dateStr);
  if (!Number.isFinite(ts)) return '';
  const diffMin = Math.max(1, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export default function App() {
  const [user, setUser] = useState<User | null>(() => getStoredUser());
  const [authOpen, setAuthOpen] = useState(false);
  const [view, setView] = useState<AppView>('home');
  const [activeTab, setActiveTab] = useState<MatchTab>('commentary');
  const [news, setNews] = useState<NewsArticle[]>([]);
  const [newsLoading, setNewsLoading] = useState(true);
  const [wicketToast, setWicketToast] = useState<string | null>(null);
  const [authToast, setAuthToast] = useState<string | null>(null);
  const [lastToastSeq, setLastToastSeq] = useState<number>(0);

  const showAuthToast = (message: string) => {
    setAuthToast(message);
    setTimeout(() => setAuthToast(null), 5000);
  };

  const stream = useMatchStream(MATCH_ID);
  const activeTeam =
    stream.match && stream.scorecard
      ? stream.scorecard.currentInnings === 1
        ? stream.match.teamA
        : stream.match.teamB
      : 'India';

  // Show an immediate in-app wicket toast whenever a new live wicket falls
  useEffect(() => {
    const latest = stream.balls[stream.balls.length - 1];
    if (!latest || !latest.isWicket || latest.seq <= lastToastSeq) return;
    if (lastToastSeq === 0) {
      setLastToastSeq(latest.seq);
      return;
    }
    setLastToastSeq(latest.seq);
    setWicketToast(
      `WICKET! ${latest.bowler} dismisses ${latest.striker} (${latest.wicketType ?? 'out'})`
    );
    const timer = setTimeout(() => setWicketToast(null), 5000);
    return () => clearTimeout(timer);
  }, [stream.balls, lastToastSeq]);

  useEffect(() => {
    let active = true;
    fetch('/api/news')
      .then((r) => r.json())
      .then((data: { articles?: NewsArticle[] }) => {
        if (active && Array.isArray(data.articles)) {
          setNews(data.articles);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setNewsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleOpenMatch = (tab: MatchTab = 'commentary') => {
    setActiveTab(tab);
    setView('match');
  };

  const handleLogout = () => {
    clearAuth();
    setUser(null);
  };

  const topStory = news[0] ?? null;

  return (
    <div className="min-h-screen bg-[#e3e6e3] pb-12 text-slate-900">
      <div className="px-0 sm:px-3">
        <CricbuzzHeader
          view={view}
          match={stream.match}
          scorecard={stream.scorecard}
          balls={stream.balls}
          connState={stream.connState}
          lastSeq={stream.lastSeq}
          cachedAt={stream.cachedAt}
          user={user}
          activeTab={activeTab}
          onGoHome={() => setView('home')}
          onOpenMatch={handleOpenMatch}
          onTabChange={setActiveTab}
          onOpenAuth={() => setAuthOpen(true)}
          onLogout={handleLogout}
        />

        <main className="mx-auto mt-2.5 max-w-[1000px]">
          {stream.error && (
            <p
              role="alert"
              className="mb-2.5 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900"
            >
              {stream.error}
            </p>
          )}

          {view === 'home' ? (
            /* ================= HOMEPAGE: Real Cricket News + Clean Editorial Grid ================= */
            <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
              {/* LEFT RAIL: Real Cricket News */}
              <aside className="lg:col-span-3 order-2 lg:order-1">
                <div className="rounded border border-slate-200 bg-white p-3.5">
                  <h2 className="text-[13px] font-bold uppercase tracking-wide text-[#009270]">
                    Latest News
                  </h2>
                  <div className="mt-2 divide-y divide-slate-100">
                    {newsLoading ? (
                      <div className="space-y-3 py-2">
                        {[1, 2, 3, 4].map((i) => (
                          <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
                        ))}
                      </div>
                    ) : news.length === 0 ? (
                      <p className="py-4 text-xs text-slate-500">
                        Unable to load live cricket news right now.
                      </p>
                    ) : (
                      news.slice(0, 7).map((article) => (
                        <a
                          key={article.link}
                          href={article.link}
                          target="_blank"
                          rel="noreferrer"
                          className="block py-2.5 hover:bg-slate-50"
                        >
                          <p className="text-[12.5px] font-medium leading-snug text-slate-800 hover:text-[#009270]">
                            {article.title}
                          </p>
                          <span className="mt-1 block text-[10px] text-slate-400">
                            {formatTimeAgo(article.pubDate)} • {article.source}
                          </span>
                        </a>
                      ))
                    )}
                  </div>
                </div>
              </aside>

              {/* CENTER: Featured Cricket Story + Quick Launch into Live Match */}
              <section className="lg:col-span-6 order-1 lg:order-2 space-y-2.5">
                <article className="overflow-hidden rounded border border-slate-200 bg-white">
                  <div className="px-4 pt-3 pb-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Featured Cricket Story
                    </p>
                  </div>

                  <div className="relative flex h-[220px] flex-col justify-end overflow-hidden bg-gradient-to-br from-[#06283d] via-[#0c4a6e] to-[#007a5e] p-5 text-white">
                    <span className="mb-2 inline-flex w-fit items-center rounded bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                      {topStory ? topStory.source : 'Krikbuzz Editorial'}
                    </span>
                    <h2 className="text-xl font-bold leading-snug sm:text-2xl">
                      {topStory
                        ? topStory.title
                        : 'India vs Australia — Live Ball-by-Ball Match Centre'}
                    </h2>
                    {topStory && (
                      <a
                        href={topStory.link}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex w-fit items-center text-xs font-semibold text-emerald-200 hover:underline"
                      >
                        Read full story →
                      </a>
                    )}
                  </div>

                  <div className="border-t border-slate-100 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#d0021b]">
                        Live Right Now
                      </p>
                      <p className="text-sm font-bold text-slate-900">
                        {activeTeam}{' '}
                        {stream.scorecard
                          ? `${stream.scorecard.runs}-${stream.scorecard.wickets} (${stream.scorecard.overs})`
                          : '0-0 (0.0)'}{' '}
                        <span className="font-normal text-slate-500">· IND vs AUS T20</span>
                      </p>
                    </div>
                    <button
                      onClick={() => handleOpenMatch('commentary')}
                      className="rounded bg-[#009270] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#007a5e]"
                    >
                      Open Live Match →
                    </button>
                  </div>
                </article>

                {/* More headlines */}
                {news.length > 7 && (
                  <div className="rounded border border-slate-200 bg-white p-4">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#009270]">
                      More Cricket Headlines
                    </h3>
                    <div className="mt-2 divide-y divide-slate-100">
                      {news.slice(7).map((article) => (
                        <a
                          key={article.link}
                          href={article.link}
                          target="_blank"
                          rel="noreferrer"
                          className="block py-2.5 text-[13px] font-medium text-slate-800 hover:text-[#009270]"
                        >
                          {article.title}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* RIGHT RAIL: Featured Match Predictions & Quick Stats */}
              <aside className="lg:col-span-3 order-3 space-y-2.5">
                <PredictionsPanel
                  match={stream.match}
                  leaderboard={stream.leaderboard}
                  user={user}
                  onRequireAuth={() => setAuthOpen(true)}
                />
              </aside>
            </div>
          ) : (
            /* ================= LIVE MATCH CENTRE (Exact Cricbuzz Match Detail Page) ================= */
            <MatchDetailView
              matchId={MATCH_ID}
              match={stream.match}
              scorecard={stream.scorecard}
              balls={stream.balls}
              summaries={stream.summaries}
              chat={stream.chat}
              leaderboard={stream.leaderboard}
              loading={stream.loading}
              user={user}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              onBackHome={() => setView('home')}
              onRequireAuth={() => setAuthOpen(true)}
            />
          )}
        </main>
      </div>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(u) => {
          setUser(u);
          showAuthToast(`Welcome back, ${u.name}!`);
        }}
        onSignupSuccess={(name) => {
          showAuthToast(`Account created for ${name}! You can log in now.`);
        }}
      />

      {/* Auth Confirmation Toast */}
      {authToast && (
        <div
          role="status"
          className="fixed right-4 top-4 z-50 flex items-center gap-3 rounded-lg border border-emerald-200 bg-[#009270] px-4 py-3 text-xs font-semibold text-white shadow-xl"
        >
          <span>{authToast}</span>
          <button
            onClick={() => setAuthToast(null)}
            aria-label="Dismiss notification"
            className="text-sm font-bold leading-none text-white/80 hover:text-white"
          >
            ×
          </button>
        </div>
      )}

      {/* Live Wicket In-App Toast */}
      {wicketToast && (
        <div
          role="alert"
          className="fixed right-4 top-4 z-50 flex items-center gap-3 rounded-lg border border-rose-500/30 bg-rose-600 px-4 py-3 text-xs font-semibold text-white shadow-xl"
        >
          <span>{wicketToast}</span>
          <button
            onClick={() => setWicketToast(null)}
            aria-label="Dismiss alert"
            className="text-sm font-bold leading-none text-white/80 hover:text-white"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
