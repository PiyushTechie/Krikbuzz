import { eventBus } from '../redis.js';
export interface RateLimitResult {
    allowed: boolean;
    remaining: number;
    retryAfterSec: number;
}
const WINDOW_MS = 10000;
const MAX_MESSAGES = 5;
const memoryBuckets = new Map<string, number[]>();
export function resetInMemoryRateLimits(): void {
    memoryBuckets.clear();
}
export async function checkChatRateLimit(userId: string, nowMs: number = Date.now(), maxMessages: number = MAX_MESSAGES, windowMs: number = WINDOW_MS): Promise<RateLimitResult> {
    const redis = eventBus.getClient();
    const key = `ratelimit:chat:${userId}`;
    if (redis) {
        try {
            const lua = `
        local key = KEYS[1]
        local now = tonumber(ARGV[1])
        local window = tonumber(ARGV[2])
        local limit = tonumber(ARGV[3])
        local member = ARGV[4]

        redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
        local count = redis.call('ZCARD', key)
        if count >= limit then
          local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
          local retryMs = window
          if oldest[2] then
            retryMs = math.max(1000, (tonumber(oldest[2]) + window) - now)
          end
          return { 0, 0, retryMs }
        end

        redis.call('ZADD', key, now, member)
        redis.call('PEXPIRE', key, window)
        return { 1, limit - count - 1, 0 }
      `;
            const member = `${nowMs}-${Math.random().toString(36).slice(2, 8)}`;
            const res = (await redis.eval(lua, 1, key, String(nowMs), String(windowMs), String(maxMessages), member)) as [
                number,
                number,
                number
            ];
            return {
                allowed: Number(res[0]) === 1,
                remaining: Number(res[1]),
                retryAfterSec: Number(res[2]) > 0 ? Math.ceil(Number(res[2]) / 1000) : 0,
            };
        }
        catch {
        }
    }
    const cutoff = nowMs - windowMs;
    const timestamps = (memoryBuckets.get(userId) ?? []).filter((t) => t > cutoff);
    if (timestamps.length >= maxMessages) {
        const oldest = timestamps[0];
        const retryMs = Math.max(1000, oldest + windowMs - nowMs);
        memoryBuckets.set(userId, timestamps);
        return {
            allowed: false,
            remaining: 0,
            retryAfterSec: Math.ceil(retryMs / 1000),
        };
    }
    timestamps.push(nowMs);
    memoryBuckets.set(userId, timestamps);
    return {
        allowed: true,
        remaining: Math.max(0, maxMessages - timestamps.length),
        retryAfterSec: 0,
    };
}
