import type { Ball, ChatMessage, InningsSummary, LeaderboardEntry, MatchSummary, Scorecard, WsMessage, } from '@krikbuzz/shared';
import { useEffect, useRef, useState } from 'react';
import { api, getWsUrl } from '../lib/api';
import { loadOfflineSnapshot, saveOfflineSnapshot } from '../lib/offlineCache';
export type ConnectionState = 'connecting' | 'live' | 'reconnecting' | 'offline';
export function useMatchStream(matchId: string) {
    const cached = useRef(loadOfflineSnapshot());
    const [match, setMatch] = useState<MatchSummary | null>(cached.current?.match ?? null);
    const [scorecard, setScorecard] = useState<Scorecard | null>(cached.current?.scorecard ?? null);
    const [balls, setBalls] = useState<Ball[]>(cached.current?.balls ?? []);
    const [chat, setChat] = useState<ChatMessage[]>([]);
    const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
    const [summaries, setSummaries] = useState<InningsSummary[]>([]);
    const [connState, setConnState] = useState<ConnectionState>('connecting');
    const [lastSeq, setLastSeq] = useState<number>(cached.current?.lastSeq ?? 0);
    const [cachedAt, setCachedAt] = useState<string | null>(cached.current?.cachedAt ?? null);
    const [loading, setLoading] = useState<boolean>(!cached.current);
    const [error, setError] = useState<string | null>(null);
    const lastSeqRef = useRef<number>(cached.current?.lastSeq ?? 0);
    const activeCycleRef = useRef<number>(cached.current?.match?.cycleNumber ?? 0);
    const matchRef = useRef<MatchSummary | null>(cached.current?.match ?? null);
    const scorecardRef = useRef<Scorecard | null>(cached.current?.scorecard ?? null);
    useEffect(() => {
        matchRef.current = match;
    }, [match]);
    useEffect(() => {
        scorecardRef.current = scorecard;
    }, [scorecard]);
    useEffect(() => {
        let active = true;
        (async () => {
            try {
                const [matchesRes, chatRes, lbRes, sumRes] = await Promise.all([
                    api.getMatches(),
                    api.getChat(matchId, 50),
                    api.getLeaderboard(matchId),
                    api.getSummaries(matchId),
                ]);
                if (!active)
                    return;
                const targetMatch = matchesRes.matches.find((m) => m.id === matchId) ?? null;
                if (targetMatch) {
                    activeCycleRef.current = targetMatch.cycleNumber;
                    setMatch(targetMatch);
                    if (targetMatch.scorecard)
                        setScorecard(targetMatch.scorecard);
                }
                setChat(chatRes.messages);
                setLeaderboard(lbRes.leaderboard);
                setSummaries(sumRes.summaries);
                setError(null);
            }
            catch (err) {
                if (!active)
                    return;
                setError(err instanceof Error
                    ? err.message
                    : 'Unable to reach server. Showing cached scorecard if available.');
            }
            finally {
                if (active)
                    setLoading(false);
            }
        })();
        return () => {
            active = false;
        };
    }, [matchId]);
    useEffect(() => {
        let closedByUser = false;
        let ws: WebSocket | null = null;
        let retryTimer: ReturnType<typeof setTimeout> | null = null;
        let retryAttempt = 0;
        const connect = () => {
            if (closedByUser)
                return;
            if (!navigator.onLine) {
                setConnState('offline');
                retryTimer = setTimeout(connect, 3000);
                return;
            }
            setConnState(retryAttempt === 0 ? 'connecting' : 'reconnecting');
            const since = lastSeqRef.current;
            const url = getWsUrl(`/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`);
            ws = new WebSocket(url);
            ws.onopen = () => {
                retryAttempt = 0;
                setConnState('live');
            };
            ws.onmessage = (evt) => {
                try {
                    const msg = JSON.parse(String(evt.data)) as WsMessage;
                    if (msg.type === 'ball') {
                        if (msg.seq > lastSeqRef.current) {
                            lastSeqRef.current = msg.seq;
                            setLastSeq(msg.seq);
                        }
                        if (msg.ball.cycleNumber > activeCycleRef.current) {
                            activeCycleRef.current = msg.ball.cycleNumber;
                            setSummaries([]);
                        }
                        setScorecard(msg.scorecard);
                        setBalls((prev) => {
                            if (prev.some((b) => b.seq === msg.seq))
                                return prev;
                            const sameCycle = prev.filter((b) => b.cycleNumber === msg.ball.cycleNumber);
                            const next = [...sameCycle, msg.ball].slice(-80);
                            saveOfflineSnapshot(matchRef.current, msg.scorecard, next, lastSeqRef.current);
                            setCachedAt(new Date().toISOString());
                            return next;
                        });
                        setMatch((prev) => prev
                            ? {
                                ...prev,
                                cycleNumber: msg.ball.cycleNumber,
                                status: msg.matchStatus ?? prev.status,
                                currentInnings: msg.ball.innings,
                                currentOver: msg.ball.over,
                                lastSeq: msg.seq,
                                scorecard: msg.scorecard,
                            }
                            : prev);
                    }
                    else if (msg.type === 'commentary') {
                        setBalls((prev) => prev.map((b) => b.seq === msg.seq ? { ...b, commentary: msg.commentary } : b));
                    }
                    else if (msg.type === 'chat') {
                        setChat((prev) => prev.some((c) => c.id === msg.message.id)
                            ? prev
                            : [...prev.slice(-99), msg.message]);
                    }
                    else if (msg.type === 'leaderboard') {
                        setLeaderboard(msg.leaderboard);
                    }
                    else if (msg.type === 'innings_summary') {
                        setSummaries((prev) => {
                            const filtered = prev.filter((s) => s.innings !== msg.summary.innings);
                            return [...filtered, msg.summary].sort((a, b) => a.innings - b.innings);
                        });
                    }
                }
                catch {
                }
            };
            ws.onclose = () => {
                if (closedByUser)
                    return;
                retryAttempt += 1;
                setConnState(navigator.onLine ? 'reconnecting' : 'offline');
                const backoffMs = Math.min(5000, 600 * 2 ** Math.min(retryAttempt, 3));
                retryTimer = setTimeout(connect, backoffMs);
            };
            ws.onerror = () => {
                ws?.close();
            };
        };
        const handleOnline = () => connect();
        const handleOffline = () => setConnState('offline');
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        connect();
        return () => {
            closedByUser = true;
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
            if (retryTimer)
                clearTimeout(retryTimer);
            ws?.close();
        };
    }, [matchId]);
    return {
        match,
        scorecard,
        balls,
        chat,
        leaderboard,
        summaries,
        connState,
        lastSeq,
        cachedAt,
        loading,
        error,
        setLeaderboard,
        setChat,
    };
}
