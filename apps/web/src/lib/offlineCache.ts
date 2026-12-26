import type { Ball, MatchSummary, Scorecard } from '@krikbuzz/shared';
const CACHE_KEY = 'krikbuzz_offline_snapshot_v1';
export interface OfflineSnapshot {
    match: MatchSummary | null;
    scorecard: Scorecard | null;
    balls: Ball[];
    lastSeq: number;
    cachedAt: string;
}
export function saveOfflineSnapshot(match: MatchSummary | null, scorecard: Scorecard | null, balls: Ball[], lastSeq: number): void {
    try {
        const snapshot: OfflineSnapshot = {
            match,
            scorecard,
            balls: balls.slice(-30),
            lastSeq,
            cachedAt: new Date().toISOString(),
        };
        localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
    }
    catch {
    }
}
export function loadOfflineSnapshot(): OfflineSnapshot | null {
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        return raw ? (JSON.parse(raw) as OfflineSnapshot) : null;
    }
    catch {
        return null;
    }
}
