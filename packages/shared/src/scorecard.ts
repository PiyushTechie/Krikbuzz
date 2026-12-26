import type { Ball, BatterStats, BowlerStats, InningsScore, OverSummary, Scorecard, } from './types.js';
export function formatOvers(legalBalls: number): string {
    const completed = Math.floor(legalBalls / 6);
    const remainder = legalBalls % 6;
    return `${completed}.${remainder}`;
}
export function calculateRunRate(runs: number, legalBalls: number): number {
    if (legalBalls <= 0)
        return 0;
    return Number((runs / (legalBalls / 6)).toFixed(2));
}
export function isExtraLegal(extraType: Ball['extraType']): boolean {
    return extraType !== 'wide' && extraType !== 'noball';
}
export function computeInningsScore(innings: number, balls: Ball[], battingTeam: string): InningsScore {
    let runs = 0;
    let wickets = 0;
    let legalBalls = 0;
    let extras = 0;
    let fours = 0;
    let sixes = 0;
    for (const ball of balls) {
        if (ball.innings !== innings)
            continue;
        runs += ball.runsTotal;
        extras += ball.runsExtra;
        if (ball.isWicket)
            wickets += 1;
        if (ball.isLegal)
            legalBalls += 1;
        if (ball.runsBat === 4)
            fours += 1;
        if (ball.runsBat === 6)
            sixes += 1;
    }
    return {
        innings,
        battingTeam,
        runs,
        wickets,
        legalBalls,
        overs: formatOvers(legalBalls),
        runRate: calculateRunRate(runs, legalBalls),
        extras,
        fours,
        sixes,
    };
}
export function computeScorecard(matchId: string, balls: Ball[], teamA: string, teamB: string, currentInnings?: number): Scorecard {
    const inningsNumbers = Array.from(new Set(balls.map((b) => b.innings))).sort((a, b) => a - b);
    if (inningsNumbers.length === 0) {
        inningsNumbers.push(currentInnings ?? 1);
    }
    const inningsScores = inningsNumbers.map((inn) => computeInningsScore(inn, balls, inn === 1 ? teamA : teamB));
    const activeInnings = currentInnings ?? inningsScores[inningsScores.length - 1].innings;
    const activeScore = inningsScores.find((s) => s.innings === activeInnings) ??
        inningsScores[inningsScores.length - 1];
    const firstInnings = inningsScores.find((s) => s.innings === 1);
    const target = activeInnings === 2 && firstInnings ? firstInnings.runs + 1 : null;
    return {
        matchId,
        currentInnings: activeInnings,
        runs: activeScore.runs,
        wickets: activeScore.wickets,
        legalBalls: activeScore.legalBalls,
        overs: activeScore.overs,
        runRate: activeScore.runRate,
        target,
        innings: inningsScores,
    };
}
export function computePlayerStats(balls: Ball[]): {
    batters: BatterStats[];
    bowlers: BowlerStats[];
    overs: OverSummary[];
} {
    const batterMap = new Map<string, BatterStats>();
    const bowlerMap = new Map<string, BowlerStats>();
    const overMap = new Map<string, OverSummary>();
    for (const ball of balls) {
        let batter = batterMap.get(ball.striker);
        if (!batter) {
            batter = {
                name: ball.striker,
                runs: 0,
                balls: 0,
                fours: 0,
                sixes: 0,
                strikeRate: 0,
                isOut: false,
            };
            batterMap.set(ball.striker, batter);
        }
        batter.runs += ball.runsBat;
        if (ball.extraType !== 'wide') {
            batter.balls += 1;
        }
        if (ball.runsBat === 4)
            batter.fours += 1;
        if (ball.runsBat === 6)
            batter.sixes += 1;
        if (ball.isWicket)
            batter.isOut = true;
        batter.strikeRate =
            batter.balls > 0 ? Number(((batter.runs / batter.balls) * 100).toFixed(2)) : 0;
        let bowler = bowlerMap.get(ball.bowler);
        if (!bowler) {
            bowler = {
                name: ball.bowler,
                legalBalls: 0,
                overs: '0.0',
                runs: 0,
                wickets: 0,
                economy: 0,
            };
            bowlerMap.set(ball.bowler, bowler);
        }
        if (ball.isLegal)
            bowler.legalBalls += 1;
        if (ball.extraType !== 'bye' && ball.extraType !== 'legbye') {
            bowler.runs += ball.runsTotal;
        }
        if (ball.isWicket && ball.wicketType !== 'run_out') {
            bowler.wickets += 1;
        }
        bowler.overs = formatOvers(bowler.legalBalls);
        bowler.economy = calculateRunRate(bowler.runs, bowler.legalBalls);
        const overKey = `${ball.innings}:${ball.over}`;
        let over = overMap.get(overKey);
        if (!over) {
            over = {
                innings: ball.innings,
                over: ball.over,
                runs: 0,
                wickets: 0,
                legalBalls: 0,
            };
            overMap.set(overKey, over);
        }
        over.runs += ball.runsTotal;
        if (ball.isWicket)
            over.wickets += 1;
        if (ball.isLegal)
            over.legalBalls += 1;
    }
    return {
        batters: Array.from(batterMap.values()).sort((a, b) => b.runs - a.runs),
        bowlers: Array.from(bowlerMap.values()).sort((a, b) => b.wickets - a.wickets || a.economy - b.economy),
        overs: Array.from(overMap.values()).sort((a, b) => a.innings - b.innings || a.over - b.over),
    };
}
