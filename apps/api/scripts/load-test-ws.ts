import { WebSocket } from 'ws';
const WS_URL = process.env.WS_URL ?? 'ws://localhost:4000/ws';
const MATCH_ID = process.env.MATCH_ID ?? 'demo';
const CLIENT_COUNT = Number(process.env.CLIENTS ?? 50);
const DISCONNECT_COUNT = Number(process.env.DISCONNECT_CLIENTS ?? 10);
const WAIT_LIVE_BALLS = Number(process.env.WAIT_LIVE_BALLS ?? 3);
interface ClientResult {
    id: number;
    seqs: number[];
    latenciesMs: number[];
    reconnected: boolean;
    disconnectedAtSeq: number | null;
    replayPassed: boolean;
    errors: string[];
}
function connectClient(id: number, since: number, result: ClientResult): Promise<WebSocket> {
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(`${WS_URL}?matchId=${MATCH_ID}&since=${since}`);
        ws.once('open', () => resolve(ws));
        ws.once('error', (err) => {
            result.errors.push(err.message);
            reject(err);
        });
        ws.on('message', (raw) => {
            try {
                const msg = JSON.parse(raw.toString()) as {
                    type: string;
                    seq?: number;
                    replay?: boolean;
                    ball?: {
                        createdAt?: string;
                    };
                };
                if (msg.type === 'ball' && typeof msg.seq === 'number') {
                    result.seqs.push(msg.seq);
                    if (!msg.replay && msg.ball?.createdAt) {
                        const latency = Date.now() - Date.parse(msg.ball.createdAt);
                        if (Number.isFinite(latency) && latency >= 0) {
                            result.latenciesMs.push(latency);
                        }
                    }
                }
            }
            catch (err) {
                result.errors.push(String(err));
            }
        });
    });
}
function sleep(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
}
async function run(): Promise<void> {
    console.log(`Opening ${CLIENT_COUNT} concurrent WebSocket clients to ${WS_URL}?matchId=${MATCH_ID}&since=0 ...`);
    const results: ClientResult[] = Array.from({ length: CLIENT_COUNT }, (_, i) => ({
        id: i + 1,
        seqs: [],
        latenciesMs: [],
        reconnected: false,
        disconnectedAtSeq: null,
        replayPassed: true,
        errors: [],
    }));
    const sockets = await Promise.all(results.map((r) => connectClient(r.id, 0, r)));
    console.log(`✓ All ${sockets.length} clients connected. Waiting for ${WAIT_LIVE_BALLS} live balls...`);
    const deadline = Date.now() + 30000;
    while (results[0].latenciesMs.length < 1 && Date.now() < deadline) {
        await sleep(200);
    }
    const victims = results.slice(0, DISCONNECT_COUNT);
    for (let i = 0; i < victims.length; i++) {
        victims[i].disconnectedAtSeq =
            victims[i].seqs.length > 0 ? victims[i].seqs[victims[i].seqs.length - 1] : 0;
        sockets[i].close();
    }
    await sleep(100);
    for (let i = 0; i < victims.length; i++) {
        if (victims[i].seqs.length > 0) {
            victims[i].disconnectedAtSeq = victims[i].seqs[victims[i].seqs.length - 1];
        }
    }
    console.log(`↷ Disconnected ${victims.length} clients at seq ~${victims[0]?.disconnectedAtSeq ?? 0}. Waiting for ~${WAIT_LIVE_BALLS} more balls...`);
    const startLiveCount = results[CLIENT_COUNT - 1].latenciesMs.length;
    const waitDeadline = Date.now() + 30000;
    while (results[CLIENT_COUNT - 1].latenciesMs.length < startLiveCount + WAIT_LIVE_BALLS &&
        Date.now() < waitDeadline) {
        await sleep(250);
    }
    const reconnectedSockets: WebSocket[] = [];
    for (let i = 0; i < victims.length; i++) {
        const since = victims[i].disconnectedAtSeq ?? 0;
        victims[i].seqs = [];
        victims[i].reconnected = true;
        reconnectedSockets.push(await connectClient(victims[i].id, since, victims[i]));
    }
    await sleep(3500);
    let referenceMaxSeq = 0;
    for (const r of results.slice(DISCONNECT_COUNT)) {
        for (const s of r.seqs) {
            if (s > referenceMaxSeq)
                referenceMaxSeq = s;
        }
    }
    let replayFailures = 0;
    for (const v of victims) {
        const isStrictlyIncreasing = v.seqs.every((s, idx) => idx === 0 || s > v.seqs[idx - 1]);
        const hasNoSkippedStart = v.seqs.length === 0 || v.seqs[0] === (v.disconnectedAtSeq ?? 0) + 1;
        const caughtUp = v.seqs.length > 0 && v.seqs[v.seqs.length - 1] >= referenceMaxSeq - 1;
        if (!isStrictlyIncreasing || !hasNoSkippedStart || !caughtUp) {
            v.replayPassed = false;
            replayFailures += 1;
        }
    }
    for (let i = DISCONNECT_COUNT; i < sockets.length; i++)
        sockets[i].close();
    for (const s of reconnectedSockets)
        s.close();
    const allLatencies = results.flatMap((r) => r.latenciesMs);
    const maxLatency = allLatencies.length > 0 ? Math.max(...allLatencies) : 0;
    const avgLatency = allLatencies.length > 0
        ? Math.round(allLatencies.reduce((a, b) => a + b, 0) / allLatencies.length)
        : 0;
    const totalErrors = results.reduce((sum, r) => sum + r.errors.length, 0);
    console.log('\n=== Krikbuzz Live WS Load & Replay Report ===');
    console.log(`Clients tested:       ${CLIENT_COUNT}`);
    console.log(`Live samples:         ${allLatencies.length}`);
    console.log(`Avg fan-out latency:  ${avgLatency} ms`);
    console.log(`Max fan-out latency:  ${maxLatency} ms (target < 1000 ms)`);
    console.log(`Reconnect replay:     ${DISCONNECT_COUNT - replayFailures}/${DISCONNECT_COUNT} PASS`);
    console.log(`Socket errors:        ${totalErrors}`);
    if (maxLatency >= 1000 || replayFailures > 0 || totalErrors > 0 || allLatencies.length === 0) {
        console.error('✗ Load test FAILED');
        process.exit(1);
    }
    console.log('✓ Load test PASSED');
}
run().catch((err) => {
    console.error('Load test error:', err);
    process.exit(1);
});
