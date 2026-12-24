import http from 'node:http';
import { createApp } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';
import { eventBus } from './redis.js';
import { enqueueBallCommentary } from './services/ai/commentary.js';
import { enqueueInningsSummary } from './services/ai/inningsSummary.js';
import { getCurrentCycleBalls, type RecordBallResult } from './services/ballEngine.js';
import { getLeaderboard, scorePredictionsForOver } from './services/predictionService.js';
import { enqueueWicketPush } from './services/pushService.js';
import { startDemoSimulator } from './services/simulator.js';
import { attachWsHub } from './ws/hub.js';

async function onBallRecorded(result: RecordBallResult): Promise<void> {
  await eventBus.publish(result.match.id, {
    type: 'ball',
    seq: result.ball.seq,
    matchId: result.match.id,
    ball: result.ball,
    scorecard: result.scorecard,
    matchStatus: result.match.status,
    replay: false,
  });

  // Non-blocking AI commentary (never delays the live ball fan-out)
  enqueueBallCommentary(result.match.id, result.ball, result.scorecard);

  // Bonus: Async Web Push notification on wickets
  if (result.ball.isWicket) {
    enqueueWicketPush(result.match, result.ball, result.scorecard);
  }

  // G2: Innings summary with 3 highlights on innings end
  if (result.inningsCompleted && result.completedInnings !== null) {
    getCurrentCycleBalls(result.match.id, result.match.cycleNumber)
      .then((balls) => enqueueInningsSummary(result.match, result.completedInnings!, balls))
      .catch((err) => console.error('[inningsSummary] load error:', err));
  }

  if (
    result.overCompleted &&
    result.completedOverInnings !== null &&
    result.completedOverNumber !== null &&
    result.completedOverRuns !== null
  ) {
    try {
      const scoredCount = await scorePredictionsForOver(
        result.match.id,
        result.match.cycleNumber,
        result.completedOverInnings,
        result.completedOverNumber,
        result.completedOverRuns
      );
      if (scoredCount > 0) {
        const leaderboard = await getLeaderboard(result.match.id);
        await eventBus.publish(result.match.id, {
          type: 'leaderboard',
          matchId: result.match.id,
          innings: result.completedOverInnings,
          over: result.completedOverNumber,
          leaderboard,
        });
      }
    } catch (err) {
      console.error('[predictions] failed to score over:', err);
    }
  }
}

async function main(): Promise<void> {
  await eventBus.connect();

  const app = createApp({ onBallRecorded });
  const server = http.createServer(app);
  const wsHub = attachWsHub(server);
  const simulator = startDemoSimulator(onBallRecorded);

  server.listen(config.PORT, () => {
    console.log(
      `[krikbuzz-api:${config.INSTANCE_ID}] HTTP + WS listening on http://localhost:${config.PORT} (ws://localhost:${config.PORT}/ws)`
    );
  });

  const shutdown = async () => {
    console.log(`[krikbuzz-api:${config.INSTANCE_ID}] shutting down...`);
    simulator.stop();
    await wsHub.close();
    await eventBus.close();
    await pool.end();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  console.error('[krikbuzz-api] fatal startup error:', err);
  process.exit(1);
});
