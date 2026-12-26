import { scorePrediction, type LeaderboardEntry, type Prediction, type PredictionBucket, } from '@krikbuzz/shared';
import { pool, withTransaction, type MatchRow } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';
export interface SubmitPredictionInput {
    matchId: string;
    userId: string;
    innings: number;
    over: number;
    bucket: PredictionBucket;
}
export async function submitPrediction(input: SubmitPredictionInput): Promise<Prediction> {
    try {
        return await withTransaction(async (client) => {
            const matchRes = await client.query<MatchRow>('SELECT * FROM matches WHERE id = $1 FOR SHARE', [input.matchId]);
            if (matchRes.rowCount === 0) {
                throw new AppError(404, `Match '${input.matchId}' not found`);
            }
            const match = matchRes.rows[0];
            if (input.over < 0 || input.over >= Number(match.overs_limit)) {
                throw new AppError(400, `Over must be between 0 and ${Number(match.overs_limit) - 1}`);
            }
            const existingBall = await client.query(`SELECT 1 FROM balls
         WHERE match_id = $1 AND cycle_number = $2 AND innings = $3 AND over = $4
         LIMIT 1`, [input.matchId, match.cycle_number, input.innings, input.over]);
            if (existingBall.rowCount && existingBall.rowCount > 0) {
                throw new AppError(409, `Predictions are locked: over ${input.over} has already started`);
            }
            if (input.innings < Number(match.current_innings)) {
                throw new AppError(409, `Predictions are locked: innings ${input.innings} has ended`);
            }
            const inserted = await client.query<{
                id: string;
                match_id: string;
                user_id: string;
                cycle_number: number;
                innings: number;
                over: number;
                bucket: PredictionBucket;
                points: number | null;
                scored_at: Date | null;
                created_at: Date;
            }>(`INSERT INTO predictions (match_id, user_id, cycle_number, innings, over, bucket)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`, [input.matchId, input.userId, match.cycle_number, input.innings, input.over, input.bucket]);
            const row = inserted.rows[0];
            return {
                id: row.id,
                matchId: row.match_id,
                userId: row.user_id,
                cycleNumber: Number(row.cycle_number),
                innings: Number(row.innings),
                over: Number(row.over),
                bucket: row.bucket,
                points: row.points,
                scoredAt: row.scored_at ? row.scored_at.toISOString() : null,
                createdAt: row.created_at.toISOString(),
            };
        });
    }
    catch (err: unknown) {
        const pgErr = err as {
            code?: string;
        };
        if (pgErr?.code === '23505') {
            throw new AppError(409, 'You have already submitted a prediction for this over');
        }
        throw err;
    }
}
export async function scorePredictionsForOver(matchId: string, cycleNumber: number, innings: number, over: number, actualRuns: number): Promise<number> {
    const pending = await pool.query<{
        id: string;
        bucket: PredictionBucket;
    }>(`SELECT id, bucket FROM predictions
     WHERE match_id = $1 AND cycle_number = $2 AND innings = $3 AND over = $4 AND points IS NULL`, [matchId, cycleNumber, innings, over]);
    if (pending.rowCount === 0)
        return 0;
    for (const row of pending.rows) {
        const pts = scorePrediction(row.bucket, actualRuns);
        await pool.query(`UPDATE predictions
       SET points = $2, scored_at = now()
       WHERE id = $1`, [row.id, pts]);
    }
    return pending.rowCount ?? 0;
}
export async function getLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
    const { rows } = await pool.query<{
        user_id: string;
        name: string;
        points: string;
        exact_hits: string;
        close_hits: string;
    }>(`SELECT
       p.user_id,
       u.name,
       COALESCE(SUM(p.points), 0)::text AS points,
       COUNT(*) FILTER (WHERE p.points = 10)::text AS exact_hits,
       COUNT(*) FILTER (WHERE p.points = 3)::text AS close_hits
     FROM predictions p
     JOIN users u ON u.id = p.user_id
     WHERE p.match_id = $1 AND p.points IS NOT NULL
     GROUP BY p.user_id, u.name
     ORDER BY SUM(p.points) DESC, COUNT(*) FILTER (WHERE p.points = 10) DESC, u.name ASC`, [matchId]);
    return rows.map((r) => ({
        userId: r.user_id,
        name: r.name,
        points: Number(r.points),
        exactHits: Number(r.exact_hits),
        closeHits: Number(r.close_hits),
    }));
}
export async function getUserPredictions(matchId: string, userId: string): Promise<Prediction[]> {
    const { rows } = await pool.query<{
        id: string;
        match_id: string;
        user_id: string;
        cycle_number: number;
        innings: number;
        over: number;
        bucket: PredictionBucket;
        points: number | null;
        scored_at: Date | null;
        created_at: Date;
    }>(`SELECT * FROM predictions
     WHERE match_id = $1 AND user_id = $2
     ORDER BY created_at DESC
     LIMIT 30`, [matchId, userId]);
    return rows.map((row) => ({
        id: row.id,
        matchId: row.match_id,
        userId: row.user_id,
        cycleNumber: Number(row.cycle_number),
        innings: Number(row.innings),
        over: Number(row.over),
        bucket: row.bucket,
        points: row.points,
        scoredAt: row.scored_at ? row.scored_at.toISOString() : null,
        createdAt: row.created_at.toISOString(),
    }));
}
