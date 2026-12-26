import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getBallsSince, listMatches, recordBall, type RecordBallResult, } from '../services/ballEngine.js';
export type OnBallRecordedHook = (result: RecordBallResult) => Promise<void> | void;
const simulateSchema = z
    .object({
    extraType: z.enum(['none', 'wide', 'noball', 'bye', 'legbye']).optional(),
    runsBat: z.number().int().min(0).max(6).optional(),
    runsExtra: z.number().int().min(0).max(6).optional(),
    isWicket: z.boolean().optional(),
    wicketType: z.string().nullable().optional(),
    striker: z.string().min(1).optional(),
    nonStriker: z.string().min(1).optional(),
    bowler: z.string().min(1).optional(),
})
    .optional();
export function createMatchesRouter(onBallRecorded?: OnBallRecordedHook): Router {
    const router = Router();
    router.get('/', async (_req, res, next) => {
        try {
            const matches = await listMatches();
            res.status(200).json({ matches });
        }
        catch (err) {
            next(err);
        }
    });
    router.get('/:id/balls', async (req, res, next) => {
        try {
            const rawSince = req.query.since;
            const since = typeof rawSince === 'string' && rawSince.trim() !== ''
                ? Number.parseInt(rawSince, 10)
                : 0;
            const safeSince = Number.isFinite(since) && since >= 0 ? since : 0;
            const balls = await getBallsSince(String(req.params.id), safeSince);
            res.status(200).json({ balls });
        }
        catch (err) {
            next(err);
        }
    });
    router.post('/:id/simulate', requireAuth, requireRole('admin'), async (req, res, next) => {
        try {
            const input = simulateSchema.parse(req.body) ?? {};
            const result = await recordBall(String(req.params.id), input);
            if (onBallRecorded) {
                await onBallRecorded(result);
            }
            res.status(200).json({
                ball: result.ball,
                scorecard: result.scorecard,
                match: result.match,
            });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
