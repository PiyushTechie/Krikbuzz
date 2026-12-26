import { computeScorecard, isExtraLegal, type Ball, type ExtraType, type MatchSummary, type Scorecard, } from '@krikbuzz/shared';
import { mapBallRow, mapMatchRow, pool, withTransaction, type BallRow, type MatchRow, } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
export interface RecordBallInput {
    extraType?: ExtraType;
    runsBat?: number;
    runsExtra?: number;
    isWicket?: boolean;
    wicketType?: string | null;
    striker?: string;
    nonStriker?: string;
    bowler?: string;
}
export interface RecordBallResult {
    match: MatchSummary;
    ball: Ball;
    scorecard: Scorecard;
    overCompleted: boolean;
    completedOverNumber: number | null;
    completedOverInnings: number | null;
    completedOverRuns: number | null;
    inningsCompleted: boolean;
    completedInnings: number | null;
    matchCompleted: boolean;
}
const TEAM_A_BATTERS = ['R. Sharma', 'S. Gill', 'V. Kohli', 'S. Yadav', 'H. Pandya', 'R. Jadeja', 'K. Rahul', 'A. Patel', 'J. Bumrah', 'M. Shami', 'K. Yadav'];
const TEAM_B_BATTERS = ['T. Head', 'D. Warner', 'M. Marsh', 'S. Smith', 'G. Maxwell', 'M. Stoinis', 'J. Inglis', 'P. Cummins', 'M. Starc', 'A. Zampa', 'J. Hazlewood'];
const TEAM_A_BOWLERS = ['J. Bumrah', 'M. Shami', 'H. Pandya', 'R. Jadeja', 'K. Yadav'];
const TEAM_B_BOWLERS = ['M. Starc', 'P. Cummins', 'J. Hazlewood', 'A. Zampa', 'G. Maxwell'];
export function deriveCurrentCrease(innings: number, inningsBalls: Ball[], wicketsSoFar: number): {
    striker: string;
    nonStriker: string;
} {
    const batters = innings === 1 ? TEAM_A_BATTERS : TEAM_B_BATTERS;
    if (inningsBalls.length === 0) {
        return { striker: batters[0], nonStriker: batters[1] };
    }
    const prev = inningsBalls[inningsBalls.length - 1];
    let striker = prev.striker;
    let nonStriker = prev.nonStriker;
    if (prev.isWicket) {
        const nextIdx = Math.min(wicketsSoFar + 1, batters.length - 1);
        striker = batters[nextIdx];
    }
    else {
        const crossedRuns = prev.extraType === 'bye' || prev.extraType === 'legbye'
            ? prev.runsExtra
            : prev.runsBat;
        if (crossedRuns % 2 === 1) {
            [striker, nonStriker] = [nonStriker, striker];
        }
    }
    if (prev.isLegal && prev.ballInOver === 6) {
        [striker, nonStriker] = [nonStriker, striker];
    }
    return { striker, nonStriker };
}
export function pickRandomDelivery(innings: number, over: number, wickets: number, crease?: {
    striker: string;
    nonStriker: string;
}): Required<Omit<RecordBallInput, 'striker' | 'nonStriker' | 'bowler'>> & {
    striker: string;
    nonStriker: string;
    bowler: string;
} {
    const batters = innings === 1 ? TEAM_A_BATTERS : TEAM_B_BATTERS;
    const bowlers = innings === 1 ? TEAM_B_BOWLERS : TEAM_A_BOWLERS;
    const strikerIdx = Math.min(wickets, batters.length - 1);
    const nonStrikerIdx = Math.min(wickets + 1, batters.length - 1);
    const striker = crease?.striker ?? batters[strikerIdx];
    const nonStriker = crease?.nonStriker ?? (batters[nonStrikerIdx] ?? batters[0]);
    const bowler = bowlers[over % bowlers.length];
    const roll = Math.random();
    let extraType: ExtraType = 'none';
    let runsBat = 0;
    let runsExtra = 0;
    let isWicket = false;
    let wicketType: string | null = null;
    if (roll < 0.04) {
        extraType = 'wide';
        runsExtra = 1;
    }
    else if (roll < 0.06) {
        extraType = 'noball';
        runsExtra = 1;
        runsBat = Math.random() < 0.35 ? 4 : Math.random() < 0.5 ? 1 : 0;
    }
    else if (roll < 0.08) {
        extraType = Math.random() < 0.5 ? 'bye' : 'legbye';
        runsExtra = 1;
    }
    else if (roll < 0.14) {
        isWicket = true;
        const types = ['caught', 'bowled', 'lbw', 'run_out'];
        wicketType = types[Math.floor(Math.random() * types.length)];
    }
    else if (roll < 0.36) {
        runsBat = 0;
    }
    else if (roll < 0.64) {
        runsBat = 1;
    }
    else if (roll < 0.77) {
        runsBat = 2;
    }
    else if (roll < 0.80) {
        runsBat = 3;
    }
    else if (roll < 0.92) {
        runsBat = 4;
    }
    else {
        runsBat = 6;
    }
    return { extraType, runsBat, runsExtra, isWicket, wicketType, striker, nonStriker, bowler };
}
export async function listMatches(): Promise<MatchSummary[]> {
    const { rows } = await pool.query<MatchRow>('SELECT * FROM matches ORDER BY id ASC');
    const matches = rows.map(mapMatchRow);
    for (const match of matches) {
        const ballsRes = await pool.query<BallRow>(`SELECT * FROM balls
       WHERE match_id = $1 AND cycle_number = $2
       ORDER BY seq ASC`, [match.id, match.cycleNumber]);
        const balls = ballsRes.rows.map(mapBallRow);
        match.scorecard = computeScorecard(match.id, balls, match.teamA, match.teamB, match.currentInnings);
    }
    return matches;
}
export async function getBallsSince(matchId: string, sinceSeq: number): Promise<Ball[]> {
    const matchCheck = await pool.query('SELECT 1 FROM matches WHERE id = $1', [matchId]);
    if (matchCheck.rowCount === 0) {
        throw new AppError(404, `Match '${matchId}' not found`);
    }
    const { rows } = await pool.query<BallRow>(`SELECT * FROM balls
     WHERE match_id = $1 AND seq > $2
     ORDER BY seq ASC`, [matchId, sinceSeq]);
    return rows.map(mapBallRow);
}
export async function getCurrentCycleBalls(matchId: string, cycleNumber: number): Promise<Ball[]> {
    const { rows } = await pool.query<BallRow>(`SELECT * FROM balls
     WHERE match_id = $1 AND cycle_number = $2
     ORDER BY seq ASC`, [matchId, cycleNumber]);
    return rows.map(mapBallRow);
}
export async function startNewDemoCycle(matchId: string): Promise<MatchSummary> {
    return withTransaction(async (client) => {
        const res = await client.query<MatchRow>('SELECT * FROM matches WHERE id = $1 FOR UPDATE', [matchId]);
        if (res.rowCount === 0) {
            throw new AppError(404, `Match '${matchId}' not found`);
        }
        const updated = await client.query<MatchRow>(`UPDATE matches
       SET cycle_number = cycle_number + 1,
           current_innings = 1,
           current_over = 0,
           status = 'live',
           updated_at = now()
       WHERE id = $1
       RETURNING *`, [matchId]);
        return mapMatchRow(updated.rows[0]);
    });
}
export async function recordBall(matchId: string, input: RecordBallInput = {}): Promise<RecordBallResult> {
    return withTransaction(async (client) => {
        const matchRes = await client.query<MatchRow>('SELECT * FROM matches WHERE id = $1 FOR UPDATE', [matchId]);
        if (matchRes.rowCount === 0) {
            throw new AppError(404, `Match '${matchId}' not found`);
        }
        let match = matchRes.rows[0];
        if (match.status === 'completed') {
            const resetRes = await client.query<MatchRow>(`UPDATE matches
         SET cycle_number = cycle_number + 1,
             current_innings = 1,
             current_over = 0,
             status = 'live',
             updated_at = now()
         WHERE id = $1
         RETURNING *`, [matchId]);
            match = resetRes.rows[0];
        }
        else if (match.status === 'innings_break') {
            const nextInnRes = await client.query<MatchRow>(`UPDATE matches
         SET current_innings = 2,
             current_over = 0,
             status = 'live',
             updated_at = now()
         WHERE id = $1
         RETURNING *`, [matchId]);
            match = nextInnRes.rows[0];
        }
        const cycleBallsRes = await client.query<BallRow>(`SELECT * FROM balls
       WHERE match_id = $1 AND cycle_number = $2
       ORDER BY seq ASC`, [matchId, match.cycle_number]);
        const cycleBalls = cycleBallsRes.rows.map(mapBallRow);
        const inningsBalls = cycleBalls.filter((b) => b.innings === match.current_innings);
        const legalBallsSoFar = inningsBalls.filter((b) => b.isLegal).length;
        const wicketsSoFar = inningsBalls.filter((b) => b.isWicket).length;
        const activeOver = Math.floor(legalBallsSoFar / 6);
        const crease = deriveCurrentCrease(match.current_innings, inningsBalls, wicketsSoFar);
        const fallback = pickRandomDelivery(match.current_innings, activeOver, wicketsSoFar, crease);
        const extraType: ExtraType = input.extraType ?? fallback.extraType;
        const isLegal = isExtraLegal(extraType);
        const runsBat = input.runsBat ?? fallback.runsBat;
        const runsExtra = input.runsExtra ??
            (extraType === 'none' ? 0 : fallback.runsExtra > 0 ? fallback.runsExtra : 1);
        const runsTotal = runsBat + runsExtra;
        const isWicket = input.isWicket ?? fallback.isWicket;
        const wicketType = isWicket ? (input.wicketType ?? fallback.wicketType ?? 'caught') : null;
        const striker = input.striker ?? fallback.striker;
        const nonStriker = input.nonStriker ?? fallback.nonStriker;
        const bowler = input.bowler ?? fallback.bowler;
        const legalBallsInCurrentOver = inningsBalls.filter((b) => b.over === activeOver && b.isLegal).length;
        const ballInOver = isLegal ? legalBallsInCurrentOver + 1 : legalBallsInCurrentOver;
        const nextSeq = Number(match.last_seq) + 1;
        const insertRes = await client.query<BallRow>(`INSERT INTO balls (
        match_id, seq, cycle_number, innings, over, ball_in_over,
        is_legal, extra_type, runs_bat, runs_extra, runs_total,
        is_wicket, wicket_type, striker, non_striker, bowler
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
      RETURNING *`, [
            matchId,
            nextSeq,
            match.cycle_number,
            match.current_innings,
            activeOver,
            ballInOver,
            isLegal,
            extraType,
            runsBat,
            runsExtra,
            runsTotal,
            isWicket,
            wicketType,
            striker,
            nonStriker,
            bowler,
        ]);
        const newBall = mapBallRow(insertRes.rows[0]);
        const allBalls = [...cycleBalls, newBall];
        const scorecard = computeScorecard(matchId, allBalls, match.team_a, match.team_b, match.current_innings);
        const overCompleted = isLegal && ballInOver === 6;
        const maxLegalBalls = Number(match.overs_limit) * 6;
        const totalLegalBallsNow = legalBallsSoFar + (isLegal ? 1 : 0);
        const totalWicketsNow = wicketsSoFar + (isWicket ? 1 : 0);
        const chasedTarget = match.current_innings === 2 &&
            scorecard.target !== null &&
            scorecard.runs >= scorecard.target;
        const inningsCompleted = totalWicketsNow >= 10 || totalLegalBallsNow >= maxLegalBalls || chasedTarget;
        let nextStatus: MatchSummary['status'] = 'live';
        let nextInnings = match.current_innings;
        let nextOver = overCompleted ? activeOver + 1 : activeOver;
        let matchCompleted = false;
        if (inningsCompleted) {
            if (match.current_innings === 1) {
                nextStatus = 'innings_break';
            }
            else {
                nextStatus = 'completed';
                matchCompleted = true;
            }
        }
        const updatedMatchRes = await client.query<MatchRow>(`UPDATE matches
       SET last_seq = $2,
           status = $3,
           current_innings = $4,
           current_over = $5,
           updated_at = now()
       WHERE id = $1
       RETURNING *`, [matchId, nextSeq, nextStatus, nextInnings, nextOver]);
        const updatedMatch = mapMatchRow(updatedMatchRes.rows[0]);
        updatedMatch.scorecard = scorecard;
        let completedOverRuns: number | null = null;
        if (overCompleted) {
            completedOverRuns = allBalls
                .filter((b) => b.innings === match.current_innings && b.over === activeOver)
                .reduce((sum, b) => sum + b.runsTotal, 0);
        }
        return {
            match: updatedMatch,
            ball: newBall,
            scorecard,
            overCompleted,
            completedOverNumber: overCompleted ? activeOver : null,
            completedOverInnings: overCompleted ? match.current_innings : null,
            completedOverRuns,
            inningsCompleted,
            completedInnings: inningsCompleted ? match.current_innings : null,
            matchCompleted,
        };
    });
}
