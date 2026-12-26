export type UserRole = 'fan' | 'admin';
export type MatchStatus = 'live' | 'innings_break' | 'completed';
export type ExtraType = 'none' | 'wide' | 'noball' | 'bye' | 'legbye';
export type PredictionBucket = '0-5' | '6-10' | '11+';
export interface User {
    id: string;
    email: string;
    name: string;
    role: UserRole;
    createdAt?: string;
}
export interface Ball {
    id?: string;
    matchId: string;
    seq: number;
    cycleNumber: number;
    innings: number;
    over: number;
    ballInOver: number;
    isLegal: boolean;
    extraType: ExtraType;
    runsBat: number;
    runsExtra: number;
    runsTotal: number;
    isWicket: boolean;
    wicketType: string | null;
    striker: string;
    nonStriker: string;
    bowler: string;
    commentary: string | null;
    createdAt: string;
}
export interface InningsScore {
    innings: number;
    battingTeam: string;
    runs: number;
    wickets: number;
    legalBalls: number;
    overs: string;
    runRate: number;
    extras: number;
    fours: number;
    sixes: number;
}
export interface Scorecard {
    matchId: string;
    currentInnings: number;
    runs: number;
    wickets: number;
    legalBalls: number;
    overs: string;
    runRate: number;
    target: number | null;
    innings: InningsScore[];
}
export interface MatchSummary {
    id: string;
    title: string;
    teamA: string;
    teamB: string;
    oversLimit: number;
    status: MatchStatus;
    currentInnings: number;
    currentOver: number;
    lastSeq: number;
    cycleNumber: number;
    scorecard?: Scorecard;
}
export interface Prediction {
    id: string;
    matchId: string;
    userId: string;
    cycleNumber: number;
    innings: number;
    over: number;
    bucket: PredictionBucket;
    points: number | null;
    scoredAt: string | null;
    createdAt: string;
}
export interface LeaderboardEntry {
    userId: string;
    name: string;
    points: number;
    exactHits: number;
    closeHits: number;
}
export interface ChatMessage {
    id: string;
    matchId: string;
    userId: string;
    userName: string;
    text: string;
    createdAt: string;
}
export interface InningsSummary {
    innings: number;
    summary: string;
    highlights: string[];
    createdAt: string;
}
export interface BatterStats {
    name: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    strikeRate: number;
    isOut: boolean;
}
export interface BowlerStats {
    name: string;
    legalBalls: number;
    overs: string;
    runs: number;
    wickets: number;
    economy: number;
}
export interface OverSummary {
    innings: number;
    over: number;
    runs: number;
    wickets: number;
    legalBalls: number;
}
export interface WsBallMessage {
    type: 'ball';
    seq: number;
    matchId: string;
    ball: Ball;
    scorecard: Scorecard;
    matchStatus?: MatchStatus;
    replay?: boolean;
}
export interface WsCommentaryMessage {
    type: 'commentary';
    seq: number;
    matchId: string;
    commentary: string;
}
export interface WsChatMessage {
    type: 'chat';
    matchId: string;
    message: ChatMessage;
}
export interface WsLeaderboardMessage {
    type: 'leaderboard';
    matchId: string;
    innings: number;
    over: number;
    leaderboard: LeaderboardEntry[];
}
export interface WsInningsSummaryMessage {
    type: 'innings_summary';
    matchId: string;
    summary: InningsSummary;
}
export interface WsReplayCompleteMessage {
    type: 'replay_complete';
    matchId: string;
    lastSeq: number;
}
export type WsMessage = WsBallMessage | WsCommentaryMessage | WsChatMessage | WsLeaderboardMessage | WsInningsSummaryMessage | WsReplayCompleteMessage;
