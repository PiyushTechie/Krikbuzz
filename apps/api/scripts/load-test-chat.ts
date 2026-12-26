import { WebSocket } from 'ws';
const API_URL = process.env.API_URL ?? 'http://localhost:4000';
const WS_URL = process.env.WS_URL ?? 'ws://localhost:4000/ws';
const MATCH_ID = process.env.MATCH_ID ?? 'demo';
const CONCURRENT_USERS = Number(process.env.CHAT_USERS ?? 50);
interface AuthResult {
    token: string;
    user: {
        id: string;
        email: string;
        name: string;
    };
}
async function getOrCreateUser(index: number, tag: string): Promise<AuthResult> {
    const email = `chattest_${tag}_${index}@krikbuzz.local`;
    const password = 'TestPassword123!';
    const name = `ChatFan ${index}`;
    const signupRes = await fetch(`${API_URL}/api/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
    });
    if (signupRes.status === 201) {
        return (await signupRes.json()) as AuthResult;
    }
    const loginRes = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
    });
    if (!loginRes.ok) {
        throw new Error(`Auth failed for ${email}: ${loginRes.status}`);
    }
    return (await loginRes.json()) as AuthResult;
}
async function sendChat(token: string, text: string): Promise<{
    status: number;
    retryAfter: string | null;
    latencyMs: number;
}> {
    const start = Date.now();
    const res = await fetch(`${API_URL}/api/matches/${MATCH_ID}/chat`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text }),
    });
    const latencyMs = Date.now() - start;
    return {
        status: res.status,
        retryAfter: res.headers.get('retry-after'),
        latencyMs,
    };
}
function sleep(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
}
async function run(): Promise<void> {
    const runId = Date.now();
    console.log('=== Krikbuzz Live Chat Rate-Limit & 50-User Concurrency Test ===\n');
    console.log('1) Testing per-user rate limit (5 messages / 10s)...');
    const rlUser = await getOrCreateUser(0, `rl_${runId}`);
    const rlStatuses: number[] = [];
    let sawRetryAfter = false;
    for (let i = 1; i <= 7; i++) {
        const r = await sendChat(rlUser.token, `Rate limit check message #${i} — great shot!`);
        rlStatuses.push(r.status);
        if (r.status === 429 && r.retryAfter)
            sawRetryAfter = true;
    }
    const rlCreated = rlStatuses.filter((s) => s === 201).length;
    const rlBlocked = rlStatuses.filter((s) => s === 429).length;
    const rlPassed = rlCreated === 5 && rlBlocked === 2;
    console.log(`   Statuses: [${rlStatuses.join(', ')}]`);
    console.log(`   201 Created: ${rlCreated} | 429 Blocked: ${rlBlocked} | Retry-After: ${sawRetryAfter ? 'YES' : 'NO'}`);
    console.log(`   Rate Limit Test: ${rlPassed ? '✓ PASS' : '✗ FAIL'}\n`);
    console.log('2) Testing chat moderation (HTTP 422)...');
    const modUser = await getOrCreateUser(0, `mod_${runId}`);
    const modRes = await sendChat(modUser.token, 'you are an idiot loser');
    const modPassed = modRes.status === 422;
    console.log(`   Abusive message status: ${modRes.status} (expected 422)`);
    console.log(`   Moderation Test: ${modPassed ? '✓ PASS' : '✗ FAIL'}\n`);
    console.log(`3) Preparing ${CONCURRENT_USERS} concurrent fan accounts...`);
    const users = await Promise.all(Array.from({ length: CONCURRENT_USERS }, (_, i) => getOrCreateUser(i + 1, `c_${runId}`)));
    const receivedIds = new Set<string>();
    const ws = new WebSocket(`${WS_URL}?matchId=${MATCH_ID}&since=999999999`);
    await new Promise<void>((resolve, reject) => {
        ws.once('open', () => resolve());
        ws.once('error', reject);
    });
    const tag = `burst-${runId}`;
    ws.on('message', (raw) => {
        try {
            const msg = JSON.parse(raw.toString()) as {
                type: string;
                message?: {
                    id: string;
                    text: string;
                };
            };
            if (msg.type === 'chat' && msg.message?.text.includes(tag)) {
                receivedIds.add(msg.message.id);
            }
        }
        catch {
        }
    });
    console.log(`   Sending ${CONCURRENT_USERS} chat messages SIMULTANEOUSLY...`);
    const burstStart = Date.now();
    const burstResults = await Promise.all(users.map((u, idx) => sendChat(u.token, `Go India! (${tag} #${idx + 1})`)));
    const totalBurstMs = Date.now() - burstStart;
    await sleep(1500);
    ws.close();
    const okCount = burstResults.filter((r) => r.status === 201).length;
    const errCount = burstResults.length - okCount;
    const latencies = burstResults.map((r) => r.latencyMs);
    const avgMs = Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length);
    const maxMs = Math.max(...latencies);
    const burstPassed = okCount === CONCURRENT_USERS && receivedIds.size === CONCURRENT_USERS;
    console.log(`   Total burst time:     ${totalBurstMs} ms`);
    console.log(`   201 Created:          ${okCount}/${CONCURRENT_USERS}`);
    console.log(`   Failed / Rate-limited:${errCount}`);
    console.log(`   Avg HTTP latency:     ${avgMs} ms`);
    console.log(`   Max HTTP latency:     ${maxMs} ms`);
    console.log(`   WS live broadcasts:   ${receivedIds.size}/${CONCURRENT_USERS}`);
    console.log(`   50-User Burst Test:   ${burstPassed ? '✓ PASS' : '✗ FAIL'}\n`);
    if (!rlPassed || !modPassed || !burstPassed) {
        console.error('✗ Chat load test FAILED');
        process.exit(1);
    }
    console.log('✓ ALL CHAT TESTS PASSED');
}
run().catch((err) => {
    console.error('Chat load test error:', err);
    process.exit(1);
});
