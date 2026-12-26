import { computeInningsScore, computePlayerStats, type Ball, type InningsSummary, type MatchSummary, } from '@krikbuzz/shared';
import { pool } from '../../db.js';
import { eventBus } from '../../redis.js';
import { generateLlmText } from './provider.js';
function fallbackInningsSummary(match: MatchSummary, innings: number, balls: Ball[]): {
    summary: string;
    highlights: string[];
} {
    const innBalls = balls.filter((b) => b.innings === innings);
    const team = innings === 1 ? match.teamA : match.teamB;
    const score = computeInningsScore(innings, innBalls, team);
    const stats = computePlayerStats(innBalls);
    const topBatter = stats.batters[0];
    const topBowler = stats.bowlers[0];
    const bestOver = [...stats.overs].sort((a, b) => b.runs - a.runs)[0];
    const summary = `${team} finished innings ${innings} on ${score.runs}/${score.wickets} in ${score.overs} overs at a run rate of ${score.runRate}.`;
    const highlights = [
        topBatter
            ? `${topBatter.name} led the batting with ${topBatter.runs} off ${topBatter.balls} balls.`
            : `Team scored ${score.runs} runs overall.`,
        topBowler
            ? `${topBowler.name} returned ${topBowler.wickets}/${topBowler.runs} in ${topBowler.overs} overs.`
            : `Bowling unit conceded ${score.extras} extras.`,
        bestOver
            ? `Biggest over was over ${bestOver.over + 1} with ${bestOver.runs} runs.`
            : `Hit ${score.fours} fours and ${score.sixes} sixes.`,
    ];
    return { summary, highlights };
}
export function enqueueInningsSummary(match: MatchSummary, innings: number, balls: Ball[]): void {
    setImmediate(async () => {
        try {
            const innBalls = balls.filter((b) => b.innings === innings);
            const team = innings === 1 ? match.teamA : match.teamB;
            const score = computeInningsScore(innings, innBalls, team);
            const stats = computePlayerStats(innBalls);
            const facts = {
                innings,
                team,
                score,
                topBatters: stats.batters.slice(0, 3),
                topBowlers: stats.bowlers.slice(0, 3),
                overs: stats.overs,
            };
            const raw = await generateLlmText({
                systemPrompt: 'Return ONLY valid JSON: {"summary": string, "highlights": [string, string, string]}. Use ONLY the provided cricket stats. Never invent numbers.',
                userPrompt: `Summarize innings ${innings} with 3 highlights:\n${JSON.stringify(facts)}`,
                timeoutMs: 4500,
                maxTokens: 220,
                temperature: 0.3,
                jsonMode: true,
            });
            let parsed: {
                summary: string;
                highlights: string[];
            } | null = null;
            if (raw) {
                try {
                    const obj = JSON.parse(raw) as {
                        summary?: string;
                        highlights?: string[];
                    };
                    if (typeof obj.summary === 'string' &&
                        Array.isArray(obj.highlights) &&
                        obj.highlights.length === 3) {
                        parsed = {
                            summary: obj.summary.trim(),
                            highlights: obj.highlights.map((h) => String(h).trim()),
                        };
                    }
                }
                catch {
                    parsed = null;
                }
            }
            const finalData = parsed ?? fallbackInningsSummary(match, innings, balls);
            const saved = await pool.query<{
                created_at: Date;
            }>(`INSERT INTO innings_summaries (match_id, cycle_number, innings, summary_text, highlights)
         VALUES ($1, $2, $3, $4, $5::jsonb)
         ON CONFLICT (match_id, cycle_number, innings) DO UPDATE
           SET summary_text = EXCLUDED.summary_text,
               highlights = EXCLUDED.highlights
         RETURNING created_at`, [
                match.id,
                match.cycleNumber,
                innings,
                finalData.summary,
                JSON.stringify(finalData.highlights),
            ]);
            const summary: InningsSummary = {
                innings,
                summary: finalData.summary,
                highlights: finalData.highlights,
                createdAt: saved.rows[0].created_at.toISOString(),
            };
            await eventBus.publish(match.id, {
                type: 'innings_summary',
                matchId: match.id,
                summary,
            });
        }
        catch (err) {
            console.error(`[inningsSummary] failed for innings ${innings}:`, err);
        }
    });
}
