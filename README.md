# Krikbuzz Live

A real-time, mobile-first cricket match centre featuring sub-second WebSocket score updates, gapless reconnect replay, over-by-over fan predictions, rate-limited & AI-moderated chat, grounded AI commentary and Q&A, Redis multi-instance pub/sub scaling, offline PWA support, voice search, and Web Push wicket alerts.

---

## Features

- **Live Match Centre** — Real-time scoreboard with runs, wickets, legal-ball overs, run rate, target, required run rate, batter/bowler mini-tables, and realistic strike rotation.
- **Gapless WebSocket Replay** — Reconnecting clients pass their last seen `seq` (`/ws?matchId=<id>&since=<seq>`) and receive every missed delivery in strict sequence order before switching to live updates.
- **Predictions & Leaderboard** — Predict next-over run buckets (`0-5`, `6-10`, `11+`), automatically locked when the over starts, with unique DB constraints and live scoring (`10` exact, `3` adjacent, `0` miss).
- **Fan Chat** — Real-time per-match chat with an atomic Redis Lua sliding-window rate limiter (`5` messages / `10s`) and two-stage moderation (local English/Hinglish filter + Gemini classifier returning `HTTP 422`).
- **Grounded AI** — Non-blocking ball-by-ball commentary, innings wraps with 3 highlights, and **Ask the Match** backed by a pre-computed TypeScript fact sheet with a post-generation numeric guardrail.
- **Authentication & Roles** — JWT Bearer auth with `bcryptjs` password hashing, strict signup validation, and server-enforced `fan` / `admin` roles.
- **PWA, Voice & Web Push** — Offline scorecard caching (`sw.js`), Web Speech API voice Q&A, and Web Push notifications for wickets.
- **Live Cricket News & Squads** — Cached cricket headlines via RSS and mirrored Playing XI / Bench / Support Staff views with player portraits.

---

## Architecture

![Gapless WebSocket Reconnect Replay](./ws-reconnect-replay-white.svg)

```text
Krikbuzz/
├── packages/
│   └── shared/      # Shared TypeScript types, scorecard math, and prediction scoring
├── apps/
│   ├── api/         # Express + ws + PostgreSQL + Redis + Gemini AI + Ball Simulator
│   └── web/         # React 18 + Vite + Tailwind CSS + Motion + Lucide Icons (PWA)
├── docker-compose.yml
└── postman_collection.json
```

### Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Motion, Lucide React |
| **Backend** | Node.js 20+, TypeScript, Express, `ws`, Zod, JWT, `bcryptjs`, `web-push` |
| **Database** | PostgreSQL (`pg` with row-level locks for monotonic `seq` generation) |
| **Cache / PubSub** | Redis (`ioredis` pub/sub, Lua rate limiter, distributed simulator leader lock) |
| **AI** | Google Gemini (`gemini-2.5-flash`) with deterministic fallback |
| **Testing** | Vitest, Supertest, custom 50-client WS & chat concurrency load tests |

---

## API & WebSocket Contract

| Endpoint | Auth | Description |
|---|---|---|
| `GET /api/health` | Public | Health check (`{ "status": "ok" }`) |
| `POST /api/auth/signup` | Public | Register a fan account (`201 { token, user }`) |
| `POST /api/auth/login` | Public | Authenticate user (`200 { token, user }`) |
| `GET /api/matches` | Public | List matches with live scorecard snapshot |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Fetch all balls after `seq`, ordered `ASC` |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Replay missed balls then stream live events |
| `POST /api/matches/:id/predictions` | Bearer | Submit `{ innings, over, bucket }` (`409` if locked/duplicate) |
| `GET /api/matches/:id/leaderboard` | Public | Fetch live prediction leaderboard |
| `GET /api/matches/:id/chat?limit=50` | Public | Fetch recent chat history |
| `POST /api/matches/:id/chat` | Bearer | Send chat message (`429` rate limit, `422` moderation) |
| `POST /api/matches/:id/ask` | Optional | Grounded Q&A over live match statistics |
| `GET /api/matches/:id/summaries` | Public | Fetch AI innings wraps for the active match cycle |
| `POST /api/matches/:id/simulate` | Admin | Manually trigger a delivery (`401`/`403` enforced) |
| `GET /api/news` | Public | Cached cricket news feed |
| `GET /api/players/photos` | Public | Cached player portrait URLs |
| `GET /api/push/public-key` | Public | Fetch VAPID public key |
| `POST /api/push/subscribe` | Optional | Register a Web Push subscription |
| `DELETE /api/push/subscribe` | Public | Remove a Web Push subscription |

A ready-to-import Postman collection is included at [postman_collection.json](./postman_collection.json).

---

## Local Development

### Prerequisites

- Node.js 20+
- `pnpm` 10+
- PostgreSQL 16+ (local instance with a `krikbuzz` database)
- Docker Desktop *(optional — used for Redis; single-instance API falls back cleanly to an in-process event bus if Redis is unavailable)*

### Setup

```powershell
# 1. Start Redis (optional for single-instance mode)
docker compose up -d redis

# 2. Install dependencies & build shared package
pnpm install
pnpm build:shared

# 3. Configure environment
# Create a .env file in the repo root (see Environment Variables below)

# 4. Run database migrations & seed demo match + admin account
pnpm db:migrate
pnpm db:seed

# 5. Start API (http://localhost:4000) and Web Client (http://localhost:5173)
pnpm dev:api
pnpm dev:web
```

### Multi-Instance Scaling (Redis Pub/Sub)

Run two API replicas pointing to the same PostgreSQL and Redis instances. A Redis Lua leader lock (`match:demo:sim:lock`) ensures only one instance drives the simulator while all connected clients on both instances receive every event:

```powershell
# Terminal 1
$env:PORT="4000"; $env:INSTANCE_ID="api-1"; pnpm dev:api

# Terminal 2
$env:PORT="4001"; $env:INSTANCE_ID="api-2"; pnpm dev:api
```

---

## Testing & Verification

```powershell
# Unit and contract tests
pnpm test

# Full workspace production build
pnpm build

# 50-client concurrent WebSocket fan-out & reconnect replay test
pnpm load-test

# Chat rate limit (5/10s), moderation (422), and 50-user simultaneous write test
pnpm load-test-chat
```

### Verified Load Test Results (Production — Render + Neon + Redis)

| Test | Result |
|---|---|
| **50-client WebSocket fan-out** | `351 ms` avg / `407 ms` max (target `< 1000 ms`) |
| **Reconnect replay (10 clients)** | `10/10 PASS` (zero gaps, zero duplicates) |
| **Socket errors** | `0` |
| **Chat rate limit (`5/10s`)** | `[201×5, 429×2]` + `Retry-After` header |
| **Chat moderation** | `422` on abusive messages |
| **50 concurrent chat writers** | `50/50` persisted & broadcast live over WebSocket |

---

## Environment Variables

| Variable | Description |
|---|---|
| `PORT` | API HTTP/WS port (default `4000`) |
| `INSTANCE_ID` | Unique identifier per API replica (e.g. `api-1`) |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection URL (`redis://` or `rediss://`) |
| `JWT_SECRET` | Secret key used to sign JWT Bearer tokens |
| `JWT_EXPIRES_IN` | Token lifetime (default `24h`) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Seeded admin credentials for `pnpm db:seed` |
| `SIMULATOR_ENABLED` | Enable/disable the always-live `demo` ball simulator |
| `SIMULATOR_INTERVAL_MS` | Delay between simulated deliveries (default `2500`) |
| `DEMO_OVERS_LIMIT` | Overs per innings for the demo match (default `5`) |
| `GEMINI_API_KEY` | Optional Gemini API key (falls back to deterministic templates if blank) |
| `GEMINI_MODEL` | Gemini model name (default `gemini-2.5-flash`) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Optional Web Push VAPID keys for wicket notifications |
| `VAPID_SUBJECT` | Contact URI for Web Push (e.g. `mailto:admin@example.com`) |
| `VITE_API_URL` | Frontend env var pointing to the deployed backend URL |

---

## Test Logins

| Role | Email | Password |
|---|---|---|
| **Admin** | `admin@krikbuzz.local` | `AdminPassword123!` *(configurable via `ADMIN_EMAIL` / `ADMIN_PASSWORD`)* |
| **Fan** | Sign up any account via UI or `POST /api/auth/signup` | Strong password (8+ chars, upper/lower/number/symbol) |

---

## Feature Status

- **Mandatory (M1–M7):** Auth & roles, sequenced live feed, WS replay, predictions & leaderboard, rate-limited & AI-moderated chat, non-blocking AI commentary & grounded Ask the Match, responsive mobile-first UI — **Complete**
- **Good to Have (G1–G2):** Redis Pub/Sub 2-instance scaling with Lua leader lock, AI innings summary with 3 highlights — **Complete**
- **Bonus:** Web Push wicket alerts, offline PWA scorecard, Voice Ask the Match — **Complete**

---

## AI Usage Log

Built with AI coding assistance (Antigravity / Gemini) for scaffolding, TypeScript boilerplate, UI layout iterations, load-test scripting, and documentation. All architecture decisions, API contracts, security fixes, real-world debugging (O(N²) replay optimization, cycle filtering, strike rotation, Hinglish moderation), and live deployment verification were reviewed and tested end-to-end.

---

## Deployment

- **Frontend (`apps/web`):** Deploy to **Vercel** (Root Directory: `apps/web`, Build Command: `cd ../.. && pnpm build:shared && pnpm --filter @krikbuzz/web build`, Output Directory: `dist`, Env: `VITE_API_URL=https://<your-api-domain>`).
- **Backend (`apps/api`):** Deploy to **Render** (Build Command: `pnpm install --no-frozen-lockfile && pnpm build:shared && pnpm build:api`, Start Command: `pnpm db:migrate && pnpm db:seed && pnpm --filter @krikbuzz/api start`).
- **Database & Cache:** **Neon** (PostgreSQL) and **Render Key Value / Redis**.

---

## License

MIT
