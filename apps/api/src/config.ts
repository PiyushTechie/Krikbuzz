import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });
const envSchema = z.object({
    PORT: z.coerce.number().int().positive().default(4000),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    INSTANCE_ID: z.string().default('api-1'),
    DATABASE_URL: z
        .string()
        .min(1)
        .default('postgresql://postgres:postgres@localhost:5432/krikbuzz'),
    REDIS_URL: z.string().default('redis://localhost:6379'),
    JWT_SECRET: z.string().min(8).default('dev-insecure-jwt-secret-change-me'),
    JWT_EXPIRES_IN: z.string().default('24h'),
    SIMULATOR_ENABLED: z
        .enum(['true', 'false'])
        .default('true')
        .transform((v) => v === 'true'),
    SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(500).default(2500),
    DEMO_OVERS_LIMIT: z.coerce.number().int().min(1).max(50).default(5),
    GEMINI_API_KEY: z.string().default(''),
    GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
    VAPID_PUBLIC_KEY: z.string().default(''),
    VAPID_PRIVATE_KEY: z.string().default(''),
    VAPID_SUBJECT: z.string().default('mailto:admin@krikbuzz.local'),
});
export const config = envSchema.parse(process.env);
