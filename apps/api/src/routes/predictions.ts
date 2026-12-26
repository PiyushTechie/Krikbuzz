import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { getLeaderboard, getUserPredictions, submitPrediction, } from '../services/predictionService.js';
export const predictionsRouter: Router = Router({ mergeParams: true });
const predictionSchema = z.object({
    innings: z.coerce.number().int().min(1).max(2),
    over: z.coerce.number().int().min(0),
    bucket: z.enum(['0-5', '6-10', '11+']),
});
predictionsRouter.post('/:id/predictions', requireAuth, async (req, res, next) => {
    try {
        const parsed = predictionSchema.parse(req.body);
        const prediction = await submitPrediction({
            matchId: String(req.params.id),
            userId: req.user!.id,
            innings: parsed.innings,
            over: parsed.over,
            bucket: parsed.bucket,
        });
        res.status(201).json({ prediction });
    }
    catch (err) {
        next(err);
    }
});
predictionsRouter.get('/:id/predictions/me', requireAuth, async (req, res, next) => {
    try {
        const predictions = await getUserPredictions(String(req.params.id), req.user!.id);
        res.status(200).json({ predictions });
    }
    catch (err) {
        next(err);
    }
});
predictionsRouter.get('/:id/leaderboard', async (req, res, next) => {
    try {
        const leaderboard = await getLeaderboard(String(req.params.id));
        res.status(200).json({ leaderboard });
    }
    catch (err) {
        next(err);
    }
});
