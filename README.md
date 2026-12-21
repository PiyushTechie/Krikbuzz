# Krikbuzz Live

A mobile-first, real-time cricket match centre with gapless WebSocket replay, over-by-over predictions, rate-limited & AI-moderated fan chat, grounded AI commentary and Q&A, Redis multi-instance pub/sub scaling, offline PWA scorecard cache, and voice "Ask the Match".

## Architecture

- **`packages/shared`** — Shared TypeScript types, pure cricket scorecard math (`computeScorecard`, `computePlayerStats`), and prediction bucket scoring (`0-5`, `6-10`, `11+`).
- **`apps/api`** — Node.js + TypeScript + Express + `ws` + PostgreSQL + Redis:
  - Transactional monotonic `seq` allocation (`SELECT ... FOR UPDATE` on `matches`).
  - WebSocket hub at `/ws?matchId=<id>&since=<seq>` with subscribe-first, buffer-live, DB replay, deduplicate, live-switch ordering.
  - Redis pub/sub event bus (`match:<id>:events`) with automatic single-instance in-process fallback.
  - Leader-locked demo ball simulator (`2.5s` cadence, looping cycles while keeping `seq` increasing).
  - Atomic Redis Lua sliding-window chat rate limiter (`5` messages / `10s`) + two-stage moderation (local blocklist + Gemini JSON classifier returning `422`).
  - Non-blocking async AI commentary queue (`setImmediate`) + grounded "Ask the Match" fact-sheet + numeric anti-hallucination guardrail.
  - Innings summary generator (3 highlights) on innings completion.
- **`apps/web`** — React 18 + Vite + Tailwind CSS mobile-first SPA with auto-reconnecting WebSocket client, offline scorecard cache (`localStorage` + service worker), and Web Speech API voice Q&A.

## Local Setup

### Prerequisites
- Node.js 20+
- `pnpm` 10+
- Local PostgreSQL running (with a database named `krikbuzz`)
- Docker Desktop (for Redis)

### 1. Configure Environment
```powershell
Copy-Item .env.example .env
# Update DATABASE_URL in .env with your local Postgres password
```

### 2. Start Redis (Docker)
```powershell
docker compose up -d redis
```

### 3. Install, Migrate & Seed
```powershell
pnpm install
pnpm build:shared
pnpm db:migrate
pnpm db:seed
```

### 4. Start API & Web Client
```powershell
# Terminal 1 (API + WS + Demo Simulator on http://localhost:4000)
pnpm dev:api

# Terminal 2 (Web client on http://localhost:5173)
pnpm dev:web
```

## Scaling Across 2 API Instances (G1)

With Redis running (`docker compose up -d redis`), launch two API instances pointing to the same Postgres and Redis:

```powershell
# Terminal 1
$env:PORT="4000"; $env:INSTANCE_ID="api-1"; pnpm dev:api

# Terminal 2
$env:PORT="4001"; $env:INSTANCE_ID="api-2"; pnpm dev:api
```

Both instances subscribe to `match:demo:events` on Redis. The simulator acquires a Redis Lua leader lock (`match:demo:sim:lock`) so only one instance bowls deliveries while **all** fans on both instances receive every ball in real time.

## Required Contract

| Endpoint | Auth | Notes |
|---|---|---|
| `GET /api/health` | Public | `{ "status": "ok" }` |
| `POST /api/auth/signup` | Public | `{ email, password, name }` → `201 { token, user }` (always `role: "fan"`) |
| `POST /api/auth/login` | Public | `{ email, password }` → `200 { token, user }` |
| `GET /api/matches` | Public | Lists matches with live scorecard snapshot |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Every ball after `seq`, ordered `ASC` |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Replays missed balls in order before live `{ "type": "ball", "seq": ... }` |
| `POST /api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`); `409` if locked/duplicate |
| `GET /api/matches/:id/leaderboard` | Public | Live scored leaderboard (`10` exact, `3` adjacent, `0` miss) |
| `GET /api/matches/:id/chat` | Public | Recent chat history |
| `POST /api/matches/:id/chat` | Bearer | `{ text }`; `429` (>5 msgs/10s), `422` (abusive content) |
| `POST /api/matches/:id/ask` | Optional | `{ question }` → `{ answer }` grounded in match stats |
| `POST /api/matches/:id/simulate` | Admin | `401` unauthenticated, `403` fan, `200` admin |

## Testing

```powershell
# Unit & contract tests
pnpm test

# 50-client concurrent WebSocket load & reconnect replay test (with API running)
pnpm load-test

# Full workspace production build
pnpm build
```

You can also import [postman_collection.json](./postman_collection.json) into Postman for quick manual API checks.

## Walkthrough Notes

- **How a reconnecting fan gets missed balls:** Client sends its last seen `seq` to `/ws?matchId=demo&since=<seq>`. The server subscribes the socket to live events into a per-connection buffer *before* querying `SELECT * FROM balls WHERE seq > $since ORDER BY seq ASC`, sends DB rows in order, drains buffered live events with `seq > highestSentSeq` (dropping duplicates), sends `replay_complete`, then switches straight to live streaming.
- **How we stop the AI from inventing stats:** TypeScript builds a structured Match Fact Sheet from Postgres first (never letting the LLM do arithmetic). The prompt forbids extrapolation and forces refusal for missing data (weather, career stats, future predictions). A post-generation numeric guardrail verifies every number in the reply exists in the fact sheet before returning it.
- **What breaks first at 100,000 fans:** Single-node WebSocket memory/file descriptors (~10k–30k sockets/node) and a Postgres read storm if 100k fans reconnect simultaneously after a blip. Fix by running a horizontal WS gateway tier behind an L4/L7 load balancer with Redis Cluster/NATS pub/sub, caching the last ~200 balls in Redis/CDN for reconnect catch-up with jittered backoff, and computing AI commentary once per ball (never per fan).
