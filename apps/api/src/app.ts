import cors from 'cors';
import express, { type Express } from 'express';
import { errorHandler } from './middleware/errorHandler.js';
import { askRouter } from './routes/ask.js';
import { authRouter } from './routes/auth.js';
import { chatRouter } from './routes/chat.js';
import { healthRouter } from './routes/health.js';
import { createMatchesRouter, type OnBallRecordedHook } from './routes/matches.js';
import { newsRouter } from './routes/news.js';
import { playersRouter } from './routes/players.js';
import { predictionsRouter } from './routes/predictions.js';
import { pushRouter } from './routes/push.js';
export interface AppOptions {
    onBallRecorded?: OnBallRecordedHook;
}
export function createApp(options: AppOptions = {}): Express {
    const app = express();
    app.use(cors());
    app.use(express.json({ limit: '1mb' }));
    app.use('/api/health', healthRouter);
    app.use('/api/auth', authRouter);
    app.use('/api/news', newsRouter);
    app.use('/api/players', playersRouter);
    app.use('/api/push', pushRouter);
    app.use('/api/matches', createMatchesRouter(options.onBallRecorded));
    app.use('/api/matches', predictionsRouter);
    app.use('/api/matches', chatRouter);
    app.use('/api/matches', askRouter);
    app.use((_req, res) => {
        res.status(404).json({ error: 'Not found' });
    });
    app.use(errorHandler);
    return app;
}
