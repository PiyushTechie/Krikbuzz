import { config } from '../config.js';
import { eventBus } from '../redis.js';
import { recordBall, type RecordBallResult } from './ballEngine.js';
const LOCK_KEY = 'match:demo:sim:lock';
const LOCK_TTL_MS = 8000;
export interface SimulatorController {
    stop: () => void;
}
async function tryAcquireOrRenewLock(): Promise<boolean> {
    const redis = eventBus.getClient();
    if (!redis) {
        return true;
    }
    try {
        const script = `
      local current = redis.call('GET', KEYS[1])
      if not current then
        redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
        return 1
      elseif current == ARGV[1] then
        redis.call('PEXPIRE', KEYS[1], ARGV[2])
        return 1
      else
        return 0
      end
    `;
        const result = await redis.eval(script, 1, LOCK_KEY, config.INSTANCE_ID, String(LOCK_TTL_MS));
        return Number(result) === 1;
    }
    catch {
        return false;
    }
}
export function startDemoSimulator(onBallRecorded: (result: RecordBallResult) => Promise<void> | void): SimulatorController {
    if (!config.SIMULATOR_ENABLED) {
        console.log(`[sim:${config.INSTANCE_ID}] disabled via SIMULATOR_ENABLED=false`);
        return { stop: () => { } };
    }
    let stopped = false;
    let runningTick = false;
    let pausedUntilMs = 0;
    const tick = async () => {
        if (stopped || runningTick)
            return;
        if (Date.now() < pausedUntilMs)
            return;
        runningTick = true;
        try {
            const isLeader = await tryAcquireOrRenewLock();
            if (!isLeader)
                return;
            const result = await recordBall('demo');
            await onBallRecorded(result);
            if (result.matchCompleted) {
                pausedUntilMs = Date.now() + 5000;
                console.log(`[sim:${config.INSTANCE_ID}] match completed — pausing 5s before next cycle`);
            }
        }
        catch (err) {
            console.error(`[sim:${config.INSTANCE_ID}] tick failed:`, err);
        }
        finally {
            runningTick = false;
        }
    };
    const timer = setInterval(() => {
        void tick();
    }, config.SIMULATOR_INTERVAL_MS);
    console.log(`[sim:${config.INSTANCE_ID}] demo simulator started (every ${config.SIMULATOR_INTERVAL_MS}ms)`);
    return {
        stop: () => {
            stopped = true;
            clearInterval(timer);
        },
    };
}
