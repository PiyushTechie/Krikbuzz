import pg from 'pg';
import type { Ball, MatchSummary } from '@krikbuzz/shared';
import { config } from './config.js';
export const pool = new pg.Pool({
    connectionString: config.DATABASE_URL,
    max: 20,
});
export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    }
    catch (err) {
        await client.query('ROLLBACK');
        throw err;
    }
    finally {
        client.release();
    }
}
export interface BallRow {
    id: string;
    match_id: string;
    seq: number;
    cycle_number: number;
    innings: number;
    over: number;
    ball_in_over: number;
    is_legal: boolean;
    extra_type: Ball['extraType'];
    runs_bat: number;
    runs_extra: number;
    runs_total: number;
    is_wicket: boolean;
    wicket_type: string | null;
    striker: string;
    non_striker: string;
    bowler: string;
    commentary: string | null;
    created_at: Date | string;
}
export function mapBallRow(row: BallRow): Ball {
    return {
        id: String(row.id),
        matchId: row.match_id,
        seq: Number(row.seq),
        cycleNumber: Number(row.cycle_number),
        innings: Number(row.innings),
        over: Number(row.over),
        ballInOver: Number(row.ball_in_over),
        isLegal: Boolean(row.is_legal),
        extraType: row.extra_type,
        runsBat: Number(row.runs_bat),
        runsExtra: Number(row.runs_extra),
        runsTotal: Number(row.runs_total),
        isWicket: Boolean(row.is_wicket),
        wicketType: row.wicket_type,
        striker: row.striker,
        nonStriker: row.non_striker,
        bowler: row.bowler,
        commentary: row.commentary,
        createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    };
}
export interface MatchRow {
    id: string;
    title: string;
    team_a: string;
    team_b: string;
    overs_limit: number;
    status: MatchSummary['status'];
    current_innings: number;
    current_over: number;
    last_seq: number;
    cycle_number: number;
}
export function mapMatchRow(row: MatchRow): MatchSummary {
    return {
        id: row.id,
        title: row.title,
        teamA: row.team_a,
        teamB: row.team_b,
        oversLimit: Number(row.overs_limit),
        status: row.status,
        currentInnings: Number(row.current_innings),
        currentOver: Number(row.current_over),
        lastSeq: Number(row.last_seq),
        cycleNumber: Number(row.cycle_number),
    };
}
