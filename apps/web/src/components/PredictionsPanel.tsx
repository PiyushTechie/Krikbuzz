import type {
  LeaderboardEntry,
  MatchSummary,
  Prediction,
  PredictionBucket,
  User,
} from '@krikbuzz/shared';
import { CheckCircle2, Clock, Target } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';

const BUCKETS: Array<{ value: PredictionBucket; label: string }> = [
  { value: '0-5', label: '0–5 runs' },
  { value: '6-10', label: '6–10 runs' },
  { value: '11+', label: '11+ runs' },
];

interface Props {
  match: MatchSummary | null;
  leaderboard: LeaderboardEntry[];
  user: User | null;
  onRequireAuth: () => void;
}

export function PredictionsPanel({ match, leaderboard, user, onRequireAuth }: Props) {
  const nextInnings = match?.currentInnings ?? 1;
  const maxOverIndex = Math.max(0, (match?.oversLimit ?? 5) - 1);
  const nextOver = match ? Math.min(maxOverIndex, match.currentOver + 1) : 1;
  const nextOverDisplay = nextOver + 1;
  const isFinalOverActive = match ? match.currentOver >= maxOverIndex : false;

  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [myPredictions, setMyPredictions] = useState<Prediction[]>([]);

  useEffect(() => {
    if (!user || !match) {
      setMyPredictions([]);
      return;
    }
    let active = true;
    api
      .getMyPredictions(match.id)
      .then((res) => {
        if (active) setMyPredictions(res.predictions);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, match?.id, match?.currentInnings, match?.currentOver, leaderboard]);

  const currentCycle = match?.cycleNumber ?? 1;
  const existingForNextOver = myPredictions.find(
    (p) =>
      p.cycleNumber === currentCycle &&
      p.innings === nextInnings &&
      p.over === nextOver
  );

  const handleSubmit = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!match || isFinalOverActive) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.submitPrediction(match.id, nextInnings, nextOver, selectedBucket);
      setMyPredictions((prev) => [res.prediction, ...prev]);
      setFeedback({
        type: 'ok',
        text: `Locked "${selectedBucket}" runs for Innings ${nextInnings}, Over ${nextOverDisplay}.`,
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
    <section aria-label="Predictions and leaderboard" className="space-y-3">
      <div className="rounded border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-[#009270]" />
          <h2 className="text-sm font-bold text-slate-900">Predict Next Over Runs</h2>
        </div>

        {/* Unmistakable target over callout */}
        <div className="mt-2.5 flex items-center justify-between rounded-lg border border-emerald-200 bg-[#e6f7f2] px-3 py-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#007a5e]">
              Predicting For
            </p>
            <p className="text-sm font-bold text-slate-900">
              Innings {nextInnings} · Over {nextOverDisplay}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#007a5e] border border-emerald-200">
            <Clock className="h-3 w-3" />
            {isFinalOverActive ? 'Closed' : 'Open'}
          </span>
        </div>

        <p className="mt-2 text-[11px] text-slate-500">
          Locks when Over {nextOverDisplay} begins · Exact{' '}
          <span className="font-semibold text-[#007a5e]">10 pts</span> · Adjacent{' '}
          <span className="font-semibold text-amber-700">3 pts</span>
        </p>

        {existingForNextOver ? (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#009270]" />
            <span>
              You locked <strong>{existingForNextOver.bucket} runs</strong> for{' '}
              <strong>Innings {nextInnings}, Over {nextOverDisplay}</strong>.
            </span>
          </div>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {BUCKETS.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => setSelectedBucket(b.value)}
                  className={`rounded-lg border px-2 py-2.5 text-center transition focus:outline-none focus:ring-2 focus:ring-[#009270] ${
                    selectedBucket === b.value
                      ? 'border-[#009270] bg-[#e6f7f2] text-[#007a5e]'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="block text-sm font-bold">{b.value}</span>
                  <span className="block text-[10px] opacity-80">runs</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || isFinalOverActive}
              className="mt-3 w-full rounded-lg bg-[#009270] px-4 py-2 text-xs font-bold text-white hover:bg-[#007a5e] disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            >
              {isFinalOverActive
                ? 'Waiting for next innings…'
                : submitting
                  ? 'Locking…'
                  : user
                    ? `Lock "${selectedBucket}" for Over ${nextOverDisplay}`
                    : `Sign in to Predict Over ${nextOverDisplay}`}
            </button>
          </>
        )}

        {feedback && (
          <p
            className={`mt-2 rounded-md px-2.5 py-1.5 text-xs ${
              feedback.type === 'ok'
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border border-rose-200 bg-rose-50 text-rose-700'
            }`}
            role="alert"
          >
            {feedback.text}
          </p>
        )}

        {/* Recent user predictions */}
        {user && myPredictions.length > 0 && (
          <div className="mt-3 border-t border-slate-100 pt-2.5">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Your Recent Picks
            </p>
            <ul className="space-y-1">
              {myPredictions.slice(0, 4).map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5 text-[11px]"
                >
                  <span className="text-slate-700">
                    Inn {p.innings} · <strong>Over {p.over + 1}</strong> · {p.bucket}
                  </span>
                  {p.points !== null ? (
                    <span
                      className={`font-bold tabular-nums ${
                        p.points === 10
                          ? 'text-[#009270]'
                          : p.points === 3
                            ? 'text-amber-700'
                            : 'text-slate-400'
                      }`}
                    >
                      +{p.points} pts
                    </span>
                  ) : (
                    <span className="text-slate-400">Pending</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="rounded border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-2.5 text-sm font-bold text-slate-900">Live Leaderboard</h3>
        {leaderboard.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">
            No scored predictions yet. Be the first on the board!
          </p>
        ) : (
          <ol className="space-y-1.5">
            {leaderboard.map((entry, idx) => (
              <li
                key={entry.userId}
                className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              >
                <span className="font-medium text-slate-800">
                  <span className="mr-2 tabular-nums text-slate-400">#{idx + 1}</span>
                  {entry.name}
                </span>
                <span className="font-bold tabular-nums text-[#007a5e]">{entry.points} pts</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
