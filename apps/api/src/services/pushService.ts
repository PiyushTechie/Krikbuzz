import * as webpush from 'web-push';
import type { Ball, MatchSummary, Scorecard } from '@krikbuzz/shared';
import { config } from '../config.js';
import { pool } from '../db.js';
let configured = false;
function ensureConfigured(): boolean {
    if (configured)
        return true;
    if (!config.VAPID_PUBLIC_KEY || !config.VAPID_PRIVATE_KEY) {
        return false;
    }
    try {
        webpush.setVapidDetails(config.VAPID_SUBJECT, config.VAPID_PUBLIC_KEY, config.VAPID_PRIVATE_KEY);
        configured = true;
        return true;
    }
    catch (err) {
        console.warn('[push] invalid VAPID configuration:', err);
        return false;
    }
}
export function isPushEnabled(): boolean {
    return ensureConfigured();
}
export function getPublicVapidKey(): string | null {
    return ensureConfigured() ? config.VAPID_PUBLIC_KEY : null;
}
export interface PushSubscriptionInput {
    endpoint: string;
    keys: {
        p256dh: string;
        auth: string;
    };
}
export async function savePushSubscription(userId: string | null, sub: PushSubscriptionInput): Promise<void> {
    await pool.query(`INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (endpoint) DO UPDATE
       SET user_id = COALESCE(EXCLUDED.user_id, push_subscriptions.user_id),
           p256dh = EXCLUDED.p256dh,
           auth = EXCLUDED.auth`, [userId, sub.endpoint, sub.keys.p256dh, sub.keys.auth]);
}
export async function removePushSubscription(endpoint: string): Promise<void> {
    await pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [endpoint]);
}
export function enqueueWicketPush(match: MatchSummary, ball: Ball, scorecard: Scorecard): void {
    if (!ball.isWicket)
        return;
    if (!ensureConfigured())
        return;
    setImmediate(async () => {
        try {
            const { rows } = await pool.query<{
                id: string;
                endpoint: string;
                p256dh: string;
                auth: string;
            }>('SELECT id, endpoint, p256dh, auth FROM push_subscriptions');
            if (rows.length === 0) {
                console.log('[push] wicket fell, but 0 push subscribers registered');
                return;
            }
            const payload = JSON.stringify({
                title: `WICKET! ${match.teamA.slice(0, 3).toUpperCase()} vs ${match.teamB.slice(0, 3).toUpperCase()}`,
                body: `${ball.bowler} dismisses ${ball.striker} (${ball.wicketType ?? 'out'}) · Score ${scorecard.runs}/${scorecard.wickets} (${scorecard.overs})`,
                url: '/',
                tag: `wicket-${match.id}-${ball.seq}`,
            });
            const results = await Promise.allSettled(rows.map(async (row) => {
                try {
                    await webpush.sendNotification({
                        endpoint: row.endpoint,
                        keys: { p256dh: row.p256dh, auth: row.auth },
                    }, payload);
                    return 'sent';
                }
                catch (err: unknown) {
                    const statusCode = (err as {
                        statusCode?: number;
                    })?.statusCode;
                    if (statusCode === 404 || statusCode === 410) {
                        await pool.query('DELETE FROM push_subscriptions WHERE id = $1', [row.id]);
                    }
                    console.warn('[push] delivery failed:', statusCode ?? err);
                    throw err;
                }
            }));
            const sentCount = results.filter((r) => r.status === 'fulfilled').length;
            console.log(`[push] wicket alert sent to ${sentCount}/${rows.length} subscriber(s)`);
        }
        catch (err) {
            console.error('[push] wicket notification error:', err);
        }
    });
}
