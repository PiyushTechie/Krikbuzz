import type http from 'node:http';
import { URL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { calculateRunRate, formatOvers, type Ball, type InningsScore, type Scorecard, type WsMessage, } from '@krikbuzz/shared';
import { mapBallRow, mapMatchRow, pool, type MatchRow } from '../db.js';
import { eventBus } from '../redis.js';
import { getBallsSince } from '../services/ballEngine.js';
interface ClientState {
    ws: WebSocket;
    matchId: string;
    mode: 'replaying' | 'live';
    highestSentSeq: number;
    liveBuffer: WsMessage[];
}
export function drainReplayBuffer(liveBuffer: WsMessage[], highestSentSeq: number): {
    toSend: WsMessage[];
    nextHighestSeq: number;
} {
    const toSend: WsMessage[] = [];
    let maxSeq = highestSentSeq;
    for (const msg of liveBuffer) {
        if (msg.type === 'ball') {
            if (msg.seq <= maxSeq)
                continue;
            maxSeq = msg.seq;
        }
        toSend.push(msg);
    }
    return { toSend, nextHighestSeq: maxSeq };
}
export interface WsHub {
    wss: WebSocketServer;
    getClientCount: (matchId?: string) => number;
    close: () => Promise<void>;
}
function sendJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
    }
}
export function attachWsHub(server: http.Server): WsHub {
    const wss = new WebSocketServer({ noServer: true });
    const clientsByMatch = new Map<string, Set<ClientState>>();
    const removeClient = (client: ClientState) => {
        const set = clientsByMatch.get(client.matchId);
        if (!set)
            return;
        set.delete(client);
        if (set.size === 0) {
            clientsByMatch.delete(client.matchId);
        }
    };
    const unsubscribeBus = eventBus.onEvent((matchId, event) => {
        const clients = clientsByMatch.get(matchId);
        if (!clients || clients.size === 0)
            return;
        for (const client of clients) {
            if (client.ws.readyState !== WebSocket.OPEN)
                continue;
            if (client.mode === 'replaying') {
                client.liveBuffer.push(event);
                continue;
            }
            if (event.type === 'ball') {
                if (event.seq <= client.highestSentSeq)
                    continue;
                client.highestSentSeq = event.seq;
            }
            sendJson(client.ws, event);
        }
    });
    server.on('upgrade', (req, socket, head) => {
        const rawUrl = req.url ?? '/';
        const url = new URL(rawUrl, 'http://localhost');
        if (url.pathname !== '/ws') {
            socket.destroy();
            return;
        }
        wss.handleUpgrade(req, socket, head, (ws) => {
            wss.emit('connection', ws, req);
        });
    });
    wss.on('connection', async (ws, req) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const matchId = (url.searchParams.get('matchId') ?? 'demo').trim() || 'demo';
        const rawSince = url.searchParams.get('since');
        const parsedSince = rawSince !== null && rawSince !== '' ? Number.parseInt(rawSince, 10) : 0;
        const sinceSeq = Number.isFinite(parsedSince) && parsedSince >= 0 ? parsedSince : 0;
        const client: ClientState = {
            ws,
            matchId,
            mode: 'replaying',
            highestSentSeq: sinceSeq,
            liveBuffer: [],
        };
        let set = clientsByMatch.get(matchId);
        if (!set) {
            set = new Set();
            clientsByMatch.set(matchId, set);
        }
        set.add(client);
        ws.on('close', () => removeClient(client));
        ws.on('error', () => removeClient(client));
        try {
            await eventBus.ensureSubscribed(matchId);
            const matchRes = await pool.query<MatchRow>('SELECT * FROM matches WHERE id = $1', [
                matchId,
            ]);
            if (matchRes.rowCount === 0) {
                sendJson(ws, { type: 'error', error: `Match '${matchId}' not found` });
                ws.close(1008, 'Match not found');
                return;
            }
            const match = mapMatchRow(matchRes.rows[0]);
            let missedBalls: Ball[];
            if (sinceSeq === 0) {
                const cycleRes = await pool.query(`SELECT * FROM balls
           WHERE match_id = $1 AND cycle_number = $2
           ORDER BY seq ASC`, [matchId, match.cycleNumber]);
                missedBalls = cycleRes.rows.map(mapBallRow);
            }
            else {
                missedBalls = await getBallsSince(matchId, sinceSeq);
            }
            let currentCycle = missedBalls[0]?.cycleNumber ?? match.cycleNumber;
            const inningsMap = new Map<number, InningsScore>();
            const getOrCreateInnings = (inn: number): InningsScore => {
                let s = inningsMap.get(inn);
                if (!s) {
                    s = {
                        innings: inn,
                        battingTeam: inn === 1 ? match.teamA : match.teamB,
                        runs: 0,
                        wickets: 0,
                        legalBalls: 0,
                        overs: '0.0',
                        runRate: 0,
                        extras: 0,
                        fours: 0,
                        sixes: 0,
                    };
                    inningsMap.set(inn, s);
                }
                return s;
            };
            const replayChunks: string[] = [];
            for (const ball of missedBalls) {
                if (ball.cycleNumber !== currentCycle) {
                    currentCycle = ball.cycleNumber;
                    inningsMap.clear();
                }
                const innScore = getOrCreateInnings(ball.innings);
                innScore.runs += ball.runsTotal;
                innScore.extras += ball.runsExtra;
                if (ball.isWicket)
                    innScore.wickets += 1;
                if (ball.isLegal)
                    innScore.legalBalls += 1;
                if (ball.runsBat === 4)
                    innScore.fours += 1;
                if (ball.runsBat === 6)
                    innScore.sixes += 1;
                innScore.overs = formatOvers(innScore.legalBalls);
                innScore.runRate = calculateRunRate(innScore.runs, innScore.legalBalls);
                const firstInnings = inningsMap.get(1);
                const scorecard: Scorecard = {
                    matchId,
                    currentInnings: ball.innings,
                    runs: innScore.runs,
                    wickets: innScore.wickets,
                    legalBalls: innScore.legalBalls,
                    overs: innScore.overs,
                    runRate: innScore.runRate,
                    target: ball.innings === 2 && firstInnings ? firstInnings.runs + 1 : null,
                    innings: Array.from(inningsMap.values()).map((s) => ({ ...s })),
                };
                if (ball.seq > client.highestSentSeq) {
                    client.highestSentSeq = ball.seq;
                }
                replayChunks.push(JSON.stringify({
                    type: 'ball',
                    seq: ball.seq,
                    matchId,
                    ball,
                    scorecard,
                    replay: true,
                }));
            }
            if (ws.readyState === WebSocket.OPEN) {
                for (const frame of replayChunks) {
                    ws.send(frame);
                }
            }
            const { toSend, nextHighestSeq } = drainReplayBuffer(client.liveBuffer, client.highestSentSeq);
            client.liveBuffer = [];
            client.highestSentSeq = nextHighestSeq;
            for (const bufferedEvent of toSend) {
                sendJson(ws, bufferedEvent);
            }
            client.mode = 'live';
            sendJson(ws, {
                type: 'replay_complete',
                matchId,
                lastSeq: client.highestSentSeq,
            });
        }
        catch (err) {
            console.error('[ws] replay error:', err);
            sendJson(ws, { type: 'error', error: 'Failed to catch up match stream' });
            ws.close(1011, 'Replay failed');
        }
    });
    return {
        wss,
        getClientCount(matchId?: string): number {
            if (matchId)
                return clientsByMatch.get(matchId)?.size ?? 0;
            let total = 0;
            for (const s of clientsByMatch.values())
                total += s.size;
            return total;
        },
        async close(): Promise<void> {
            unsubscribeBus();
            for (const set of clientsByMatch.values()) {
                for (const client of set) {
                    client.ws.close(1001, 'Server shutting down');
                }
            }
            clientsByMatch.clear();
            await new Promise<void>((resolve) => wss.close(() => resolve()));
        },
    };
}
