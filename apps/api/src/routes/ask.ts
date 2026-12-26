import { Router } from 'express';
import { z } from 'zod';
import { mapMatchRow, pool, type MatchRow } from '../db.js';
import { optionalAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { answerMatchQuestion, buildMatchFactSheet } from '../services/ai/askMatch.js';
import { getCurrentCycleBalls } from '../services/ballEngine.js';
export const askRouter: Router = Router({ mergeParams: true });
const askSchema = z.object({
    question: z.string().trim().min(1, 'Question cannot be empty').max(300),
});
askRouter.post('/:id/ask', optionalAuth, async (req, res, next) => {
    try {
        const matchId = String(req.params.id);
        const { question } = askSchema.parse(req.body);
        const matchRes = await pool.query<MatchRow>('SELECT * FROM matches WHERE id = $1', [
            matchId,
        ]);
        if (matchRes.rowCount === 0) {
            throw new AppError(404, `Match '${matchId}' not found`);
        }
        const match = mapMatchRow(matchRes.rows[0]);
        const balls = await getCurrentCycleBalls(matchId, match.cycleNumber);
        const factSheet = buildMatchFactSheet(match, balls);
        const answer = await answerMatchQuestion(question, factSheet);
        res.status(200).json({ answer });
    }
    catch (err) {
        next(err);
    }
});
askRouter.get('/:id/summaries', async (req, res, next) => {
    try {
        const matchId = String(req.params.id);
        const matchRes = await pool.query<MatchRow>('SELECT * FROM matches WHERE id = $1', [
            matchId,
        ]);
        if (matchRes.rowCount === 0) {
            throw new AppError(404, `Match '${matchId}' not found`);
        }
        const match = matchRes.rows[0];
        const { rows } = await pool.query<{
            innings: number;
            summary_text: string;
            highlights: string[];
            created_at: Date;
        }>(`SELECT innings, summary_text, highlights, created_at
       FROM innings_summaries
       WHERE match_id = $1 AND cycle_number = $2
       ORDER BY innings ASC`, [matchId, match.cycle_number]);
        res.status(200).json({
            summaries: rows.map((r) => ({
                innings: Number(r.innings),
                summary: r.summary_text,
                highlights: r.highlights,
                createdAt: r.created_at.toISOString(),
            })),
        });
    }
    catch (err) {
        next(err);
    }
});
