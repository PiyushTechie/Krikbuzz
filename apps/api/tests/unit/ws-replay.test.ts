import { describe, expect, it } from 'vitest';
import type { Ball, Scorecard, WsMessage } from '@krikbuzz/shared';
import { drainReplayBuffer } from '../../src/ws/hub.js';
function fakeBallMsg(seq: number): WsMessage {
    const ball: Ball = {
        matchId: 'demo',
        seq,
        cycleNumber: 1,
        innings: 1,
        over: 0,
        ballInOver: 1,
        isLegal: true,
        extraType: 'none',
        runsBat: 1,
        runsExtra: 0,
        runsTotal: 1,
        isWicket: false,
        wicketType: null,
        striker: 'V. Kohli',
        nonStriker: 'R. Sharma',
        bowler: 'M. Starc',
        commentary: null,
        createdAt: new Date().toISOString(),
    };
    const scorecard: Scorecard = {
        matchId: 'demo',
        currentInnings: 1,
        runs: seq,
        wickets: 0,
        legalBalls: seq,
        overs: `0.${seq}`,
        runRate: 6,
        target: null,
        innings: [],
    };
    return { type: 'ball', seq, matchId: 'demo', ball, scorecard, replay: false };
}
describe('WS replay buffer deduplication', () => {
    it('drops duplicate balls already sent during DB replay and keeps newer live balls in order', () => {
        const liveBuffer: WsMessage[] = [
            fakeBallMsg(12),
            fakeBallMsg(13),
            fakeBallMsg(14),
            fakeBallMsg(15),
        ];
        const { toSend, nextHighestSeq } = drainReplayBuffer(liveBuffer, 13);
        expect(toSend.map((m) => (m.type === 'ball' ? m.seq : null))).toEqual([14, 15]);
        expect(nextHighestSeq).toBe(15);
    });
    it('preserves non-ball events (chat, commentary) while deduplicating balls', () => {
        const liveBuffer: WsMessage[] = [
            fakeBallMsg(5),
            {
                type: 'commentary',
                seq: 5,
                matchId: 'demo',
                commentary: 'Crisp single to mid-on!',
            },
            fakeBallMsg(6),
        ];
        const { toSend, nextHighestSeq } = drainReplayBuffer(liveBuffer, 5);
        expect(toSend.map((m) => m.type)).toEqual(['commentary', 'ball']);
        expect(nextHighestSeq).toBe(6);
    });
});
