import type { User } from '@krikbuzz/shared';
import { useState } from 'react';
import { AskMatchPanel } from './components/AskMatchPanel';
import { AuthModal } from './components/AuthModal';
import { BallFeed } from './components/BallFeed';
import { ChatPanel } from './components/ChatPanel';
import { PredictionsPanel } from './components/PredictionsPanel';
import {
  GlobalNavbar,
  MatchHeroCard,
  type MatchTab,
} from './components/ScoreboardHeader';
import { ScorecardPanel } from './components/ScorecardPanel';
import { useMatchStream } from './hooks/useMatchStream';
import { clearAuth, getStoredUser } from './lib/api';

const MATCH_ID = 'demo';

export default function App() {
  const [user, setUser] = useState<User | null>(() => getStoredUser());
  const [authOpen, setAuthOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<MatchTab>('commentary');

  const stream = useMatchStream(MATCH_ID);

  const handleLogout = () => {
    clearAuth();
    setUser(null);
  };

  return (
    <div className="min-h-screen bg-[#e3e6e3]/70 text-slate-900 pb-12">
      <GlobalNavbar
        match={stream.match}
        scorecard={stream.scorecard}
        connState={stream.connState}
        lastSeq={stream.lastSeq}
        user={user}
        onHome={() => setActiveTab('commentary')}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
      />

      <main className="mx-auto max-w-[1060px] px-3 pt-4 sm:px-4">
        {stream.error && (
          <p
            role="alert"
            className="mb-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900"
          >
            {stream.error}
          </p>
        )}

        {/* Match Hero Header + Single Underline Tabs */}
        <MatchHeroCard
          match={stream.match}
          scorecard={stream.scorecard}
          balls={stream.balls}
          connState={stream.connState}
          cachedAt={stream.cachedAt}
          activeTab={activeTab}
          onTabChange={setActiveTab}
        />

        {/* Content body: 8-col primary + 4-col sidebar */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-4">
            {activeTab === 'commentary' && (
              <BallFeed
                balls={stream.balls}
                summaries={stream.summaries}
                loading={stream.loading}
              />
            )}
            {activeTab === 'scorecard' && (
              <ScorecardPanel balls={stream.balls} scorecard={stream.scorecard} />
            )}
            {activeTab === 'predictions' && (
              <PredictionsPanel
                match={stream.match}
                leaderboard={stream.leaderboard}
                user={user}
                onRequireAuth={() => setAuthOpen(true)}
              />
            )}
            {activeTab === 'chat' && (
              <ChatPanel
                matchId={MATCH_ID}
                messages={stream.chat}
                user={user}
                onRequireAuth={() => setAuthOpen(true)}
              />
            )}
            {activeTab === 'ask' && <AskMatchPanel matchId={MATCH_ID} />}
          </div>

          {/* Right Rail: stays uncluttered and never duplicates active main tab */}
          <aside className="hidden lg:block lg:col-span-4 space-y-4">
            {activeTab !== 'predictions' && (
              <PredictionsPanel
                match={stream.match}
                leaderboard={stream.leaderboard}
                user={user}
                onRequireAuth={() => setAuthOpen(true)}
              />
            )}
            {activeTab !== 'ask' && <AskMatchPanel matchId={MATCH_ID} />}
            {activeTab === 'predictions' && (
              <ChatPanel
                matchId={MATCH_ID}
                messages={stream.chat}
                user={user}
                onRequireAuth={() => setAuthOpen(true)}
              />
            )}
          </aside>
        </div>
      </main>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(u) => setUser(u)}
      />
    </div>
  );
}
