import { EventEmitter } from 'node:events';
import { Redis } from 'ioredis';
import type { WsMessage } from '@krikbuzz/shared';
import { config } from './config.js';
export type MatchEventListener = (matchId: string, event: WsMessage) => void;
const CHANNEL_PREFIX = 'match:';
const CHANNEL_SUFFIX = ':events';
function channelForMatch(matchId: string): string {
    return `${CHANNEL_PREFIX}${matchId}${CHANNEL_SUFFIX}`;
}
class EventBus {
    private pub: Redis | null = null;
    private sub: Redis | null = null;
    private localEmitter = new EventEmitter();
    private listeners = new Set<MatchEventListener>();
    private subscribedChannels = new Set<string>();
    private redisReady = false;
    constructor() {
        this.localEmitter.setMaxListeners(0);
    }
    async connect(): Promise<boolean> {
        if (this.redisReady)
            return true;
        try {
            const opts = {
                maxRetriesPerRequest: 1,
                lazyConnect: true,
                retryStrategy: () => null,
            };
            const pub = new Redis(config.REDIS_URL, opts);
            const sub = new Redis(config.REDIS_URL, opts);
            pub.on('error', () => { });
            sub.on('error', () => { });
            await Promise.all([pub.connect(), sub.connect()]);
            sub.on('message', (channel: string, raw: string) => {
                if (!channel.startsWith(CHANNEL_PREFIX) || !channel.endsWith(CHANNEL_SUFFIX)) {
                    return;
                }
                const matchId = channel.slice(CHANNEL_PREFIX.length, channel.length - CHANNEL_SUFFIX.length);
                try {
                    const event = JSON.parse(raw) as WsMessage;
                    this.dispatch(matchId, event);
                }
                catch (err) {
                    console.error('[redis] invalid event payload:', err);
                }
            });
            this.pub = pub;
            this.sub = sub;
            this.redisReady = true;
            console.log(`[redis:${config.INSTANCE_ID}] connected to ${config.REDIS_URL}`);
            return true;
        }
        catch {
            console.warn(`[redis:${config.INSTANCE_ID}] unavailable at ${config.REDIS_URL} — using in-process event bus fallback`);
            this.pub = null;
            this.sub = null;
            this.redisReady = false;
            return false;
        }
    }
    isRedisConnected(): boolean {
        return this.redisReady && this.pub !== null;
    }
    getClient(): Redis | null {
        return this.isRedisConnected() ? this.pub : null;
    }
    onEvent(listener: MatchEventListener): () => void {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }
    async ensureSubscribed(matchId: string): Promise<void> {
        if (this.subscribedChannels.has(matchId))
            return;
        this.subscribedChannels.add(matchId);
        if (this.redisReady && this.sub) {
            await this.sub.subscribe(channelForMatch(matchId));
        }
        else {
            this.localEmitter.on(matchId, (event: WsMessage) => {
                this.dispatch(matchId, event);
            });
        }
    }
    async publish(matchId: string, event: WsMessage): Promise<void> {
        if (this.redisReady && this.pub) {
            await this.pub.publish(channelForMatch(matchId), JSON.stringify(event));
            return;
        }
        this.localEmitter.emit(matchId, event);
    }
    private dispatch(matchId: string, event: WsMessage): void {
        for (const listener of this.listeners) {
            listener(matchId, event);
        }
    }
    async close(): Promise<void> {
        this.subscribedChannels.clear();
        this.listeners.clear();
        this.localEmitter.removeAllListeners();
        await Promise.allSettled([
            this.pub ? this.pub.quit() : Promise.resolve(),
            this.sub ? this.sub.quit() : Promise.resolve(),
        ]);
        this.pub = null;
        this.sub = null;
        this.redisReady = false;
    }
}
export const eventBus = new EventBus();
