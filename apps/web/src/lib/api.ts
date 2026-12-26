import type { Ball, ChatMessage, InningsSummary, LeaderboardEntry, MatchSummary, Prediction, PredictionBucket, User, } from '@krikbuzz/shared';
const RAW_API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.trim() ?? '';
export const API_BASE = RAW_API_URL.replace(/\/+$/, '');
export function getWsUrl(pathWithQuery: string): string {
    if (API_BASE) {
        const wsBase = API_BASE.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
        return `${wsBase}${pathWithQuery}`;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}${pathWithQuery}`;
}
export function apiUrl(path: string): string {
    return `${API_BASE}${path}`;
}
const TOKEN_KEY = 'krikbuzz_token';
const USER_KEY = 'krikbuzz_user';
export function getStoredToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
}
export function getStoredUser(): User | null {
    try {
        const raw = localStorage.getItem(USER_KEY);
        return raw ? (JSON.parse(raw) as User) : null;
    }
    catch {
        return null;
    }
}
export function saveAuth(token: string, user: User): void {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
}
export function clearAuth(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
}
export class ApiError extends Error {
    constructor(public status: number, message: string, public data?: Record<string, unknown>) {
        super(message);
    }
}
async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
    const token = getStoredToken();
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...((options.headers as Record<string, string>) ?? {}),
    };
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(apiUrl(path), { ...options, headers });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
        const msg = typeof data.error === 'string'
            ? data.error
            : `Request failed with status ${res.status}`;
        throw new ApiError(res.status, msg, data);
    }
    return data as T;
}
export const api = {
    signup(email: string, password: string, name: string) {
        return apiFetch<{
            token: string;
            user: User;
        }>('/api/auth/signup', {
            method: 'POST',
            body: JSON.stringify({ email, password, name }),
        });
    },
    login(email: string, password: string) {
        return apiFetch<{
            token: string;
            user: User;
        }>('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
        });
    },
    getMatches() {
        return apiFetch<{
            matches: MatchSummary[];
        }>('/api/matches');
    },
    getBalls(matchId: string, since = 0) {
        return apiFetch<{
            balls: Ball[];
        }>(`/api/matches/${matchId}/balls?since=${since}`);
    },
    getLeaderboard(matchId: string) {
        return apiFetch<{
            leaderboard: LeaderboardEntry[];
        }>(`/api/matches/${matchId}/leaderboard`);
    },
    getMyPredictions(matchId: string) {
        return apiFetch<{
            predictions: Prediction[];
        }>(`/api/matches/${matchId}/predictions/me`);
    },
    submitPrediction(matchId: string, innings: number, over: number, bucket: PredictionBucket) {
        return apiFetch<{
            prediction: Prediction;
        }>(`/api/matches/${matchId}/predictions`, {
            method: 'POST',
            body: JSON.stringify({ innings, over, bucket }),
        });
    },
    getChat(matchId: string, limit = 50) {
        return apiFetch<{
            messages: ChatMessage[];
        }>(`/api/matches/${matchId}/chat?limit=${limit}`);
    },
    sendChat(matchId: string, text: string) {
        return apiFetch<{
            message: ChatMessage;
        }>(`/api/matches/${matchId}/chat`, {
            method: 'POST',
            body: JSON.stringify({ text }),
        });
    },
    askMatch(matchId: string, question: string) {
        return apiFetch<{
            answer: string;
        }>(`/api/matches/${matchId}/ask`, {
            method: 'POST',
            body: JSON.stringify({ question }),
        });
    },
    getSummaries(matchId: string) {
        return apiFetch<{
            summaries: InningsSummary[];
        }>(`/api/matches/${matchId}/summaries`);
    },
};
