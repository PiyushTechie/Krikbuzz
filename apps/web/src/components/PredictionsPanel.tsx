import type {
  LeaderboardEntry,
  MatchSummary,
  PredictionBucket,
  User,
} from '@krikbuzz/shared';
import { useState } from 'react';
import { api, ApiError } from '../lib/api';

const BUCKETS: PredictionBucket[] = ['0-5', '6-10', '11+'];

interface Props {
  match: MatchSummary | null;
  leaderboard: LeaderboardEntry[];
  user: User | null;
  onRequireAuth: () => void;
}

export function PredictionsPanel({ match, leaderboard, user, onRequireAuth }: Props) {
  const nextInnings = match?.currentInnings ?? 1;
  const nextOver = match ? Math.min(match.oversLimit - 1, match.currentOver + 1) : 1;

  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!match) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      await api.submitPrediction(match.id, nextInnings, nextOver, selectedBucket);
      setFeedback({
        type: 'ok',
        text: `Locked in "${selectedBucket}" runs for Innings ${nextInnings}, Over ${nextOver + 1}!`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to submit prediction',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-label="Predictions and leaderboard" className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Predict Next Over Runs</h2>
        <p className="mt-1 text-xs text-slate-500">
          Innings {nextInnings} · Over {nextOver + 1} · Exact ={' '}
          <span className="text-emerald-700 font-semibold">10 pts</span>, Adjacent ={' '}
          <span className="text-amber-700 font-semibold">3 pts</span>
        </p>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {BUCKETS.map((bucket) => (
            <button
              key={bucket}
              type="button"
              onClick={() => setSelectedBucket(bucket)}
              className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                selectedBucket === bucket
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {bucket}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="mt-3 w-full rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-emerald-400"
        >
          {submitting
            ? 'Submitting…'
            : user
              ? `Lock Prediction (${selectedBucket})`
              : 'Sign in to Predict'}
        </button>

        {feedback && (
          <p
            className={`mt-2 rounded-md px-2.5 py-1.5 text-xs ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}
            role="alert"
          >
            {feedback.text}
          </p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-2.5 text-sm font-semibold text-slate-900">Live Leaderboard</h3>
        {leaderboard.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">
            No scored predictions yet. Be the first on the board!
          </p>
        ) : (
          <ol className="space-y-1.5">
            {leaderboard.map((entry, idx) => (
              <li
                key={entry.userId}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              >
                <span className="font-medium text-slate-800">
                  <span className="mr-2 text-slate-400">#{idx + 1}</span>
                  {entry.name}
                </span>
                <span className="font-bold text-emerald-700">{entry.points} pts</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
