import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth } from '../middleware/auth.js';
import { getPublicVapidKey, isPushEnabled, removePushSubscription, savePushSubscription, } from '../services/pushService.js';
export const pushRouter: Router = Router();
const subscribeSchema = z.object({
    endpoint: z.string().url(),
    keys: z.object({
        p256dh: z.string().min(1),
        auth: z.string().min(1),
    }),
});
pushRouter.get('/public-key', (_req, res) => {
    res.status(200).json({
        enabled: isPushEnabled(),
        publicKey: getPublicVapidKey(),
    });
});
pushRouter.post('/subscribe', optionalAuth, async (req, res, next) => {
    try {
        const sub = subscribeSchema.parse(req.body);
        await savePushSubscription(req.user?.id ?? null, sub);
        res.status(201).json({ ok: true, enabled: isPushEnabled() });
    }
    catch (err) {
        next(err);
    }
});
const unsubscribeSchema = z.object({
    endpoint: z.string().url(),
});
pushRouter.delete('/subscribe', async (req, res, next) => {
    try {
        const { endpoint } = unsubscribeSchema.parse(req.body);
        await removePushSubscription(endpoint);
        res.status(200).json({ ok: true });
    }
    catch (err) {
        next(err);
    }
});
