import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
export class AppError extends Error {
    constructor(public statusCode: number, message: string, public details?: unknown) {
        super(message);
        this.name = 'AppError';
    }
}
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
    if (err instanceof AppError) {
        res.status(err.statusCode).json({
            error: err.message,
            ...(err.details !== undefined ? { details: err.details } : {}),
        });
        return;
    }
    if (err instanceof ZodError) {
        res.status(400).json({
            error: 'Validation failed',
            details: err.flatten().fieldErrors,
        });
        return;
    }
    if (err instanceof SyntaxError &&
        'status' in err &&
        (err as {
            status?: number;
        }).status === 400 &&
        'body' in err) {
        res.status(400).json({
            error: 'Invalid JSON syntax in request body',
        });
        return;
    }
    console.error('[api error]', err);
    res.status(500).json({ error: 'Internal server error' });
}
