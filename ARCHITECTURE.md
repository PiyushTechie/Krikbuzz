# Krikbuzz Live — Architecture

## Overview

Krikbuzz Live is a real-time, mobile-first cricket match centre designed for sub-second fan updates, gapless reconnect replay, interactive over predictions, moderated chat, and grounded AI features.

![Gapless WebSocket Reconnect Replay](./ws-reconnect-replay-white.svg)

## System Components

| Component | Location | Responsibility |
|---|---|---|
| **Web Client (PWA)** | `apps/web` | React 18 + Vite + Tailwind CSS SPA hosted on Vercel. Maintains auto-reconnecting WebSocket connection tracking `lastSeq`, caches latest match state for offline viewing, supports Voice Q&A and Web Push wicket alerts. |
| **API & WebSocket Hub** | `apps/api` | Node.js + TypeScript + Express + `ws` hosted on Render. Serves REST endpoints, upgrades `/ws` connections, enforces JWT/role auth, and fans out live match events. |
| **Shared Domain** | `packages/shared` | Pure TypeScript types, cricket scorecard math (`computeScorecard`, `computePlayerStats`), and prediction scoring matrix shared between backend and frontend. |
| **Ball Simulator** | `apps/api/src/services/simulator.ts` | Generates an always-live `demo` match (1 ball every 2.5s) with realistic strike rotation, looping forever across match cycles while keeping `seq` monotonic. |
| **PostgreSQL** | Neon | Persistent source of truth for `users`, `matches`, `balls`, `predictions`, `chat_messages`, `innings_summaries`, and `push_subscriptions`. |
| **Redis** | Render Key Value | Pub/Sub backbone (`match:<id>:events`) for multi-instance fan-out, Lua sliding-window chat rate limiter (`5/10s`), and Lua distributed simulator leader lock. |
| **AI Layer** | `apps/api/src/services/ai` | Gemini 2.5 Flash adapter with deterministic fallbacks for non-blocking ball commentary, English/Hinglish chat moderation, innings wraps, and grounded Q&A. |

## Core Engineering Flows

### 1. Atomic Sequence Numbers (`seq`)
Every delivery is committed inside a PostgreSQL transaction locking the match row (`SELECT ... FROM matches WHERE id = $1 FOR UPDATE`). The server increments `last_seq`, inserts the ball, updates match state, and commits. When a demo match finishes, `cycle_number` increments while `seq` keeps rising monotonically so reconnecting clients never skip new balls.

### 2. Gapless WebSocket Reconnect Replay
When a client connects to `/ws?matchId=demo&since=<lastSeq>`:
1. Register socket in `REPLAYING` mode with a per-connection `liveBuffer[]`.
2. **Subscribe to Redis first** so live events arriving during the DB query are buffered (no gap window).
3. Query PostgreSQL:
   - `since > 0`: fetch every ball with `seq > since` ordered `ASC`.
   - `since === 0`: fetch the current match cycle only to keep initial joins fast.
4. Stream replayed balls using O(1) incremental scorecard tracking.
5. Drain `liveBuffer[]`, dropping any duplicate balls with `seq <= highestSentSeq`.
6. Emit `replay_complete` and switch socket to `LIVE` mode.

### 3. Predictions & Leaderboard
- Locking check runs inside a transaction against existing `balls` for `(cycle_number, innings, over)`.
- Double predictions are prevented by a database `UNIQUE (match_id, user_id, cycle_number, innings, over)` constraint (`HTTP 409`).
- On the 6th legal ball of an over, pending predictions are scored (`10` exact, `3` adjacent, `0` miss) and the updated leaderboard is broadcast over Redis/WS.

### 4. Chat Rate Limiting & Moderation
- **Rate limit:** Atomic Redis Lua sorted-set sliding window (`5` messages / `10s` per user → `HTTP 429` with `Retry-After`).
- **Moderation:** Two-stage pipeline before persistence or broadcast — fast local English/Hinglish blocklist followed by a Gemini JSON classifier (`HTTP 422` on abuse).

### 5. Grounded AI & Anti-Hallucination Guardrail
- **Commentary:** Enqueued asynchronously via `setImmediate` after ball broadcast so AI latency never blocks live scores.
- **Ask the Match:** TypeScript computes a structured Match Fact Sheet directly from Postgres first. Gemini answers strictly from that JSON and refuses unanswerable questions (weather, career stats, predictions). `verifyNumbersGrounded()` checks every number in the output against the fact sheet before returning it.

## Data Model (PostgreSQL)

| Table | Purpose | Key Constraints / Indexes |
|---|---|---|
| `users` | Fan & admin accounts | `email` UNIQUE, `role` ENUM (`fan`, `admin`) |
| `matches` | Match metadata & live state | `id` PK (`'demo'`), `last_seq`, `cycle_number`, `status` |
| `balls` | Sequenced delivery log | `UNIQUE (match_id, seq)`, index `(match_id, seq ASC)` |
| `predictions` | Next-over fan picks | `UNIQUE (match_id, user_id, cycle_number, innings, over)` |
| `chat_messages` | Moderated fan chat | index `(match_id, created_at DESC)` |
| `innings_summaries` | AI innings wraps (3 highlights) | `UNIQUE (match_id, cycle_number, innings)` |
| `push_subscriptions` | Web Push endpoints | `endpoint` UNIQUE |

## Key Trade-offs

| Decision | Chosen Approach | Trade-off |
|---|---|---|
| **Monotonic `seq`** | Postgres row lock (`FOR UPDATE`) | Slight write serialization on one match row in exchange for guaranteed gap-free, strictly increasing `seq` |
| **Reconnect catch-up** | `since=0` loads current cycle; `since>0` loads all missed balls | Keeps initial joins `< 50 ms` even after thousands of demo balls while guaranteeing 100% replay on reconnect |
| **AI commentary** | Async `setImmediate` queue + template fallback | Live score updates never wait on LLM latency; brief delay before commentary line fills in |
| **Chat moderation** | Fast local blocklist + Gemini JSON classifier (fail-open on timeout) | Zero-latency blocking of obvious abuse and resilient chat uptime even under LLM rate limits |
| **Hosting split** | Vercel (`apps/web`) + Render (`apps/api`) + Neon + Render Redis | Zero rewrite of Express/`ws`/`ioredis`; free-tier Render sleeps after idle (cold start ~25s) |

## Multi-Instance Scaling & Production Considerations

- **Horizontal scaling:** Multiple API replicas share Postgres and Redis. A Redis Lua leader lock (`match:demo:sim:lock`) guarantees only one replica generates simulator balls while all replicas fan out events to their attached WebSocket clients.
- **Bottlenecks at 100,000 fans:** Single-node WebSocket memory/event loop and simultaneous Postgres reads on mass reconnects.
- **Next-stage scaling path:** Dedicated WS gateway tier behind a load balancer with Redis Cluster/NATS, caching the last ~200 balls in Redis/edge CDN for reconnect catch-up with jittered exponential backoff, write-through scorecard snapshots, and computing AI commentary once per ball.

## Verified Benchmarks

- **Production (Render + Neon + Redis, 50 WS clients):** `351 ms` avg / `407 ms` max latency, `10/10` reconnect replay PASS, `0` socket errors.
- **Local (2 API instances + Redis, 50 WS clients):** `11 ms` avg / `17 ms` max latency, `10/10` reconnect replay PASS.
- **Chat load test:** `5×201 / 2×429` rate limit with `Retry-After`, `422` moderation, `50/50` simultaneous writers broadcast live.
- **HTTP health (`autocannon`, 50 connections):** `927 req/s` avg (`1,545 req/s` peak), `37 ms` median latency.
