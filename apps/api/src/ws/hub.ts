import type http from 'node:http';
import { URL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { computeScorecard, type Ball, type WsMessage } from '@krikbuzz/shared';
import { pool, mapMatchRow, type MatchRow } from '../db.js';
import { eventBus } from '../redis.js';
import { getBallsSince } from '../services/ballEngine.js';

interface ClientState {
  ws: WebSocket;
  matchId: string;
  mode: 'replaying' | 'live';
  highestSentSeq: number;
  liveBuffer: WsMessage[];
}

/**
 * Pure helper for draining buffered live events after DB replay.
 * Exported so unit tests can verify zero gaps and zero duplicates.
 */
export function drainReplayBuffer(
  liveBuffer: WsMessage[],
  highestSentSeq: number
): { toSend: WsMessage[]; nextHighestSeq: number } {
  const toSend: WsMessage[] = [];
  let maxSeq = highestSentSeq;

  for (const msg of liveBuffer) {
    if (msg.type === 'ball') {
      if (msg.seq <= maxSeq) continue; // deduplicate already-replayed ball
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
    if (!set) return;
    set.delete(client);
    if (set.size === 0) {
      clientsByMatch.delete(client.matchId);
    }
  };

  const unsubscribeBus = eventBus.onEvent((matchId, event) => {
    const clients = clientsByMatch.get(matchId);
    if (!clients || clients.size === 0) return;

    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (client.mode === 'replaying') {
        client.liveBuffer.push(event);
        continue;
      }

      if (event.type === 'ball') {
        if (event.seq <= client.highestSentSeq) continue;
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

    // 1. Register client in REPLAYING mode and subscribe FIRST (prevents gap window)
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

      // 2. Fetch match info + missed balls from Postgres in strict seq ASC order
      const matchRes = await pool.query<MatchRow>('SELECT * FROM matches WHERE id = $1', [
        matchId,
      ]);
      if (matchRes.rowCount === 0) {
        sendJson(ws, { type: 'error', error: `Match '${matchId}' not found` });
        ws.close(1008, 'Match not found');
        return;
      }
      const match = mapMatchRow(matchRes.rows[0]);

      const missedBalls: Ball[] = await getBallsSince(matchId, sinceSeq);
      const runningBalls: Ball[] = [];

      // 3. Stream missed balls in order before any live events
      for (const ball of missedBalls) {
        if (ball.cycleNumber === match.cycleNumber) {
          runningBalls.push(ball);
        }
        const scorecard = computeScorecard(
          matchId,
          runningBalls,
          match.teamA,
          match.teamB,
          ball.innings
        );
        if (ball.seq > client.highestSentSeq) {
          client.highestSentSeq = ball.seq;
        }
        sendJson(ws, {
          type: 'ball',
          seq: ball.seq,
          matchId,
          ball,
          scorecard,
          replay: true,
        });
      }

      // 4. Drain live events buffered during DB catch-up, skipping duplicates
      const { toSend, nextHighestSeq } = drainReplayBuffer(
        client.liveBuffer,
        client.highestSentSeq
      );
      client.liveBuffer = [];
      client.highestSentSeq = nextHighestSeq;
      for (const bufferedEvent of toSend) {
        sendJson(ws, bufferedEvent);
      }

      // 5. Switch to live mode
      client.mode = 'live';
      sendJson(ws, {
        type: 'replay_complete',
        matchId,
        lastSeq: client.highestSentSeq,
      });
    } catch (err) {
      console.error('[ws] replay error:', err);
      sendJson(ws, { type: 'error', error: 'Failed to catch up match stream' });
      ws.close(1011, 'Replay failed');
    }
  });

  return {
    wss,
    getClientCount(matchId?: string): number {
      if (matchId) return clientsByMatch.get(matchId)?.size ?? 0;
      let total = 0;
      for (const s of clientsByMatch.values()) total += s.size;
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
