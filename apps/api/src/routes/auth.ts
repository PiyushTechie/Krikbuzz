import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { signToken } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
export const authRouter: Router = Router();
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]{2,}@[a-zA-Z0-9-]{2,}(?:\.[a-zA-Z0-9-]{2,})*\.[a-zA-Z]{2,}$/;
const TYPO_DOMAINS = new Set([
    'g.com',
    'gm.com',
    'gmai.com',
    'gmial.com',
    'gmal.com',
    'gmail.co',
    'yaho.com',
    'yahho.com',
    'hotmal.com',
    'outlok.com',
]);
const signupSchema = z.object({
    email: z
        .string()
        .trim()
        .toLowerCase()
        .refine((e) => EMAIL_REGEX.test(e), 'Enter a valid email address')
        .refine((e) => {
        const domain = e.split('@')[1] ?? '';
        return !TYPO_DOMAINS.has(domain);
    }, 'Email domain looks misspelled (did you mean @gmail.com / @yahoo.com?)'),
    password: z
        .string()
        .min(8, 'Password must be at least 8 characters')
        .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
        .regex(/[a-z]/, 'Password must include at least one lowercase letter')
        .regex(/[0-9]/, 'Password must include at least one number')
        .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character'),
    name: z
        .string()
        .trim()
        .min(2, 'Name must be at least 2 characters')
        .max(80, 'Name must be 80 characters or fewer')
        .regex(/[A-Za-z]/, 'Name must contain letters'),
});
const loginSchema = z.object({
    email: z.string().trim().email().transform((e) => e.toLowerCase()),
    password: z.string().min(1),
});
authRouter.post('/signup', async (req, res, next) => {
    try {
        const parsed = signupSchema.parse(req.body);
        const passwordHash = await bcrypt.hash(parsed.password, 10);
        const result = await pool.query<{
            id: string;
            email: string;
            name: string;
            role: 'fan' | 'admin';
            created_at: Date;
        }>(`INSERT INTO users (email, password_hash, name, role)
       VALUES ($1, $2, $3, 'fan')
       RETURNING id, email, name, role, created_at`, [parsed.email, passwordHash, parsed.name]);
        const user = result.rows[0];
        const token = signToken({
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
        });
        res.status(201).json({
            token,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
            },
        });
    }
    catch (err: unknown) {
        const pgErr = err as {
            code?: string;
        };
        if (pgErr?.code === '23505') {
            next(new AppError(409, 'Email is already registered'));
            return;
        }
        next(err);
    }
});
authRouter.post('/login', async (req, res, next) => {
    try {
        const parsed = loginSchema.parse(req.body);
        const result = await pool.query<{
            id: string;
            email: string;
            name: string;
            role: 'fan' | 'admin';
            password_hash: string;
        }>(`SELECT id, email, name, role, password_hash
       FROM users
       WHERE email = $1`, [parsed.email]);
        if (result.rowCount === 0) {
            next(new AppError(401, 'Invalid email or password'));
            return;
        }
        const user = result.rows[0];
        const ok = await bcrypt.compare(parsed.password, user.password_hash);
        if (!ok) {
            next(new AppError(401, 'Invalid email or password'));
            return;
        }
        const token = signToken({
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
        });
        res.status(200).json({
            token,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
            },
        });
    }
    catch (err) {
        next(err);
    }
});
