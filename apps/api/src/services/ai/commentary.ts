import type { Ball, Scorecard } from '@krikbuzz/shared';
import { pool } from '../../db.js';
import { eventBus } from '../../redis.js';
import { generateLlmText } from './provider.js';
function fallbackCommentary(ball: Ball, scorecard: Scorecard): string {
    const overLabel = `${ball.over}.${ball.ballInOver}`;
    if (ball.isWicket) {
        return `${overLabel}: WICKET! ${ball.bowler} removes ${ball.striker} (${ball.wicketType ?? 'out'}) — score ${scorecard.runs}/${scorecard.wickets}.`;
    }
    if (ball.extraType === 'wide') {
        return `${overLabel}: Wide from ${ball.bowler}, ${ball.runsTotal} extra run added to the total (${scorecard.runs}/${scorecard.wickets}).`;
    }
    if (ball.extraType === 'noball') {
        return `${overLabel}: No-ball from ${ball.bowler}! ${ball.runsTotal} total runs off the free delivery.`;
    }
    if (ball.runsBat === 6) {
        return `${overLabel}: HUGE SIX! ${ball.striker} sends ${ball.bowler} sailing into the stands!`;
    }
    if (ball.runsBat === 4) {
        return `${overLabel}: FOUR! ${ball.striker} crunches ${ball.bowler} cleanly to the boundary rope.`;
    }
    if (ball.runsBat === 0 && ball.runsExtra === 0) {
        return `${overLabel}: Tight dot ball from ${ball.bowler} to ${ball.striker}, building pressure.`;
    }
    return `${overLabel}: ${ball.striker} works ${ball.bowler} for ${ball.runsTotal} run${ball.runsTotal === 1 ? '' : 's'} (${scorecard.runs}/${scorecard.wickets}).`;
}
export function enqueueBallCommentary(matchId: string, ball: Ball, scorecard: Scorecard): void {
    setImmediate(async () => {
        try {
            const factLine = JSON.stringify({
                over: `${ball.over}.${ball.ballInOver}`,
                striker: ball.striker,
                bowler: ball.bowler,
                runsBat: ball.runsBat,
                runsExtra: ball.runsExtra,
                runsTotal: ball.runsTotal,
                extraType: ball.extraType,
                isWicket: ball.isWicket,
                wicketType: ball.wicketType,
                score: `${scorecard.runs}/${scorecard.wickets}`,
                overs: scorecard.overs,
            });
            const aiText = await generateLlmText({
                systemPrompt: 'You are a crisp cricket commentator. Write EXACTLY one lively sentence of commentary using ONLY the JSON ball facts provided. Never invent speeds, fielders, stadiums, or stats not in the JSON.',
                userPrompt: `Ball facts: ${factLine}`,
                timeoutMs: 3000,
                maxTokens: 60,
                temperature: 0.6,
            });
            const commentary = (aiText ?? fallbackCommentary(ball, scorecard)).replace(/\s+/g, ' ').trim();
            await pool.query(`UPDATE balls SET commentary = $3
         WHERE match_id = $1 AND seq = $2`, [matchId, ball.seq, commentary]);
            await eventBus.publish(matchId, {
                type: 'commentary',
                seq: ball.seq,
                matchId,
                commentary,
            });
        }
        catch (err) {
            console.error(`[commentary] failed for seq ${ball.seq}:`, err);
        }
    });
}
