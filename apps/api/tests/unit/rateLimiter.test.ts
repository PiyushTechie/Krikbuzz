import { beforeEach, describe, expect, it } from 'vitest';
import { checkChatRateLimit, resetInMemoryRateLimits, } from '../../src/services/rateLimiter.js';
describe('chat rate limiter (5 messages / 10 seconds)', () => {
    beforeEach(() => {
        resetInMemoryRateLimits();
    });
    it('allows up to 5 messages inside 10s and blocks the 6th', async () => {
        const t0 = 1000000;
        for (let i = 0; i < 5; i++) {
            const res = await checkChatRateLimit('user-1', t0 + i * 500);
            expect(res.allowed).toBe(true);
        }
        const sixth = await checkChatRateLimit('user-1', t0 + 3000);
        expect(sixth.allowed).toBe(false);
        expect(sixth.retryAfterSec).toBeGreaterThan(0);
    });
    it('recovers after the 10 second sliding window expires', async () => {
        const t0 = 1000000;
        for (let i = 0; i < 5; i++) {
            await checkChatRateLimit('user-2', t0);
        }
        expect((await checkChatRateLimit('user-2', t0 + 1000)).allowed).toBe(false);
        expect((await checkChatRateLimit('user-2', t0 + 10001)).allowed).toBe(true);
    });
    it('isolates limits per user', async () => {
        const t0 = 1000000;
        for (let i = 0; i < 5; i++) {
            await checkChatRateLimit('user-a', t0);
        }
        expect((await checkChatRateLimit('user-b', t0)).allowed).toBe(true);
    });
});
