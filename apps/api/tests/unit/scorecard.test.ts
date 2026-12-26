import { describe, expect, it } from 'vitest';
import { calculateRunRate, computePlayerStats, computeScorecard, formatOvers, isExtraLegal, type Ball, } from '@krikbuzz/shared';
function makeBall(overrides: Partial<Ball> & {
    seq: number;
}): Ball {
    return {
        matchId: 'demo',
        cycleNumber: 1,
        innings: 1,
        over: 0,
        ballInOver: 1,
        isLegal: true,
        extraType: 'none',
        runsBat: 0,
        runsExtra: 0,
        runsTotal: 0,
        isWicket: false,
        wicketType: null,
        striker: 'V. Kohli',
        nonStriker: 'R. Sharma',
        bowler: 'M. Starc',
        commentary: null,
        createdAt: new Date().toISOString(),
        ...overrides,
    };
}
describe('scorecard math', () => {
    it('formats overs from legal balls only', () => {
        expect(formatOvers(0)).toBe('0.0');
        expect(formatOvers(5)).toBe('0.5');
        expect(formatOvers(6)).toBe('1.0');
        expect(formatOvers(14)).toBe('2.2');
    });
    it('handles run rate safely at zero balls', () => {
        expect(calculateRunRate(0, 0)).toBe(0);
        expect(calculateRunRate(12, 6)).toBe(12);
        expect(calculateRunRate(9, 6)).toBe(9);
        expect(calculateRunRate(10, 4)).toBe(15);
    });
    it('treats wide and noball as illegal, bye and legbye as legal', () => {
        expect(isExtraLegal('none')).toBe(true);
        expect(isExtraLegal('bye')).toBe(true);
        expect(isExtraLegal('legbye')).toBe(true);
        expect(isExtraLegal('wide')).toBe(false);
        expect(isExtraLegal('noball')).toBe(false);
    });
    it('computes runs, wickets, overs, and run rate correctly with extras', () => {
        const balls: Ball[] = [
            makeBall({ seq: 1, runsBat: 4, runsTotal: 4 }),
            makeBall({ seq: 2, isLegal: false, extraType: 'wide', runsExtra: 1, runsTotal: 1 }),
            makeBall({ seq: 3, ballInOver: 2, isWicket: true, wicketType: 'bowled' }),
            makeBall({ seq: 4, ballInOver: 3, isLegal: false, extraType: 'noball', runsBat: 1, runsExtra: 1, runsTotal: 2 }),
            makeBall({ seq: 5, ballInOver: 3, extraType: 'bye', runsExtra: 1, runsTotal: 1 }),
        ];
        const card = computeScorecard('demo', balls, 'India', 'Australia', 1);
        expect(card.runs).toBe(8);
        expect(card.wickets).toBe(1);
        expect(card.legalBalls).toBe(3);
        expect(card.overs).toBe('0.3');
        expect(card.runRate).toBe(16);
    });
    it('computes batting and bowling stats accurately', () => {
        const balls: Ball[] = [
            makeBall({ seq: 1, runsBat: 6, runsTotal: 6, striker: 'R. Sharma' }),
            makeBall({ seq: 2, ballInOver: 2, isLegal: false, extraType: 'wide', runsExtra: 1, runsTotal: 1, striker: 'R. Sharma' }),
            makeBall({ seq: 3, ballInOver: 2, runsBat: 0, runsTotal: 0, isWicket: true, wicketType: 'caught', striker: 'R. Sharma' }),
        ];
        const stats = computePlayerStats(balls);
        expect(stats.batters[0]).toMatchObject({
            name: 'R. Sharma',
            runs: 6,
            balls: 2,
            sixes: 1,
            isOut: true,
            strikeRate: 300,
        });
        expect(stats.bowlers[0]).toMatchObject({
            name: 'M. Starc',
            legalBalls: 2,
            overs: '0.2',
            runs: 7,
            wickets: 1,
        });
    });
});
