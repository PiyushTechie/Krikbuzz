import { describe, expect, it } from 'vitest';
import type { Ball, MatchSummary } from '@krikbuzz/shared';
import { answerMatchQuestion, buildMatchFactSheet, verifyNumbersGrounded, } from '../../src/services/ai/askMatch.js';
const match: MatchSummary = {
    id: 'demo',
    title: 'IND vs AUS',
    teamA: 'India',
    teamB: 'Australia',
    oversLimit: 5,
    status: 'live',
    currentInnings: 1,
    currentOver: 0,
    lastSeq: 3,
    cycleNumber: 1,
};
const sampleBalls: Ball[] = [
    {
        matchId: 'demo',
        seq: 1,
        cycleNumber: 1,
        innings: 1,
        over: 0,
        ballInOver: 1,
        isLegal: true,
        extraType: 'none',
        runsBat: 4,
        runsExtra: 0,
        runsTotal: 4,
        isWicket: false,
        wicketType: null,
        striker: 'V. Kohli',
        nonStriker: 'R. Sharma',
        bowler: 'M. Starc',
        commentary: null,
        createdAt: new Date().toISOString(),
    },
    {
        matchId: 'demo',
        seq: 2,
        cycleNumber: 1,
        innings: 1,
        over: 0,
        ballInOver: 2,
        isLegal: true,
        extraType: 'none',
        runsBat: 6,
        runsExtra: 0,
        runsTotal: 6,
        isWicket: false,
        wicketType: null,
        striker: 'V. Kohli',
        nonStriker: 'R. Sharma',
        bowler: 'M. Starc',
        commentary: null,
        createdAt: new Date().toISOString(),
    },
    {
        matchId: 'demo',
        seq: 3,
        cycleNumber: 1,
        innings: 1,
        over: 0,
        ballInOver: 3,
        isLegal: true,
        extraType: 'none',
        runsBat: 0,
        runsExtra: 0,
        runsTotal: 0,
        isWicket: true,
        wicketType: 'bowled',
        striker: 'R. Sharma',
        nonStriker: 'V. Kohli',
        bowler: 'M. Starc',
        commentary: null,
        createdAt: new Date().toISOString(),
    },
];
describe('Ask the Match grounding & guardrail', () => {
    const factSheet = buildMatchFactSheet(match, sampleBalls);
    it('answers top scorer accurately from stored data', async () => {
        const answer = await answerMatchQuestion('Who is the top scorer?', factSheet);
        expect(answer).toContain('V. Kohli');
        expect(answer).toContain('10');
    });
    it('refuses questions the match data cannot answer', async () => {
        const weather = await answerMatchQuestion('What is the weather forecast tomorrow?', factSheet);
        expect(weather.toLowerCase()).toContain("don't have data");
        const predict = await answerMatchQuestion('Who will win this match?', factSheet);
        expect(predict.toLowerCase()).toContain("don't have data");
    });
    it('numeric guardrail allows grounded numbers and rejects invented numbers', () => {
        expect(verifyNumbersGrounded('V. Kohli has scored 10 runs at a strike rate of 500.', factSheet)).toBe(true);
        expect(verifyNumbersGrounded('V. Kohli scored 87 runs in 32 balls.', factSheet)).toBe(false);
    });
});
