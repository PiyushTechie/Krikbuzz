import { Router } from 'express';
import { z } from 'zod';
import type { ChatMessage } from '@krikbuzz/shared';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { eventBus } from '../redis.js';
import { moderateChatMessage } from '../services/ai/moderation.js';
import { checkChatRateLimit } from '../services/rateLimiter.js';
export const chatRouter: Router = Router({ mergeParams: true });
const chatBodySchema = z.object({
    text: z.string().trim().min(1, 'Message cannot be empty').max(400),
});
chatRouter.get('/:id/chat', async (req, res, next) => {
    try {
        const matchId = String(req.params.id);
        const rawLimit = req.query.limit;
        const limit = Math.min(100, Math.max(1, typeof rawLimit === 'string' ? Number.parseInt(rawLimit, 10) || 50 : 50));
        const { rows } = await pool.query<{
            id: string;
            match_id: string;
            user_id: string;
            user_name: string;
            text: string;
            created_at: Date;
        }>(`SELECT id, match_id, user_id, user_name, text, created_at
       FROM chat_messages
       WHERE match_id = $1
       ORDER BY created_at DESC
       LIMIT $2`, [matchId, limit]);
        const messages: ChatMessage[] = rows.reverse().map((r) => ({
            id: r.id,
            matchId: r.match_id,
            userId: r.user_id,
            userName: r.user_name,
            text: r.text,
            createdAt: r.created_at.toISOString(),
        }));
        res.status(200).json({ messages });
    }
    catch (err) {
        next(err);
    }
});
chatRouter.post('/:id/chat', requireAuth, async (req, res, next) => {
    try {
        const matchId = String(req.params.id);
        const { text } = chatBodySchema.parse(req.body);
        const rate = await checkChatRateLimit(req.user!.id);
        if (!rate.allowed) {
            res.setHeader('Retry-After', String(rate.retryAfterSec));
            res.status(429).json({
                error: 'Rate limit exceeded: max 5 messages per 10 seconds',
                retryAfterSec: rate.retryAfterSec,
            });
            return;
        }
        const mod = await moderateChatMessage(text);
        if (!mod.allowed) {
            res.status(422).json({
                error: 'Message blocked by moderation',
                reason: mod.reason ?? 'Abusive content is not allowed',
            });
            return;
        }
        const matchCheck = await pool.query('SELECT 1 FROM matches WHERE id = $1', [matchId]);
        if (matchCheck.rowCount === 0) {
            throw new AppError(404, `Match '${matchId}' not found`);
        }
        const inserted = await pool.query<{
            id: string;
            match_id: string;
            user_id: string;
            user_name: string;
            text: string;
            created_at: Date;
        }>(`INSERT INTO chat_messages (match_id, user_id, user_name, text)
       VALUES ($1, $2, $3, $4)
       RETURNING id, match_id, user_id, user_name, text, created_at`, [matchId, req.user!.id, req.user!.name, text]);
        const r = inserted.rows[0];
        const message: ChatMessage = {
            id: r.id,
            matchId: r.match_id,
            userId: r.user_id,
            userName: r.user_name,
            text: r.text,
            createdAt: r.created_at.toISOString(),
        };
        await eventBus.publish(matchId, {
            type: 'chat',
            matchId,
            message,
        });
        res.status(201).json({ message });
    }
    catch (err) {
        next(err);
    }
});
