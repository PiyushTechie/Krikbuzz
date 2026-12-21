CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('fan', 'admin');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE match_status AS ENUM ('live', 'innings_break', 'completed');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE extra_type AS ENUM ('none', 'wide', 'noball', 'bye', 'legbye');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE prediction_bucket AS ENUM ('0-5', '6-10', '11+');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  role          user_role NOT NULL DEFAULT 'fan',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS matches (
  id              TEXT PRIMARY KEY,
  title           TEXT NOT NULL,
  team_a          TEXT NOT NULL,
  team_b          TEXT NOT NULL,
  overs_limit     INT NOT NULL DEFAULT 5,
  status          match_status NOT NULL DEFAULT 'live',
  current_innings INT NOT NULL DEFAULT 1,
  current_over    INT NOT NULL DEFAULT 0,
  last_seq        INT NOT NULL DEFAULT 0,
  cycle_number    INT NOT NULL DEFAULT 1,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS balls (
  id            BIGSERIAL PRIMARY KEY,
  match_id      TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  seq           INT NOT NULL,
  cycle_number  INT NOT NULL DEFAULT 1,
  innings       INT NOT NULL,
  over          INT NOT NULL,
  ball_in_over  INT NOT NULL,
  is_legal      BOOLEAN NOT NULL DEFAULT true,
  extra_type    extra_type NOT NULL DEFAULT 'none',
  runs_bat      INT NOT NULL DEFAULT 0,
  runs_extra    INT NOT NULL DEFAULT 0,
  runs_total    INT NOT NULL,
  is_wicket     BOOLEAN NOT NULL DEFAULT false,
  wicket_type   TEXT,
  striker       TEXT NOT NULL,
  non_striker   TEXT NOT NULL,
  bowler        TEXT NOT NULL,
  commentary    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (match_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls (match_id, seq ASC);
CREATE INDEX IF NOT EXISTS idx_balls_match_cycle ON balls (match_id, cycle_number, innings, over);

CREATE TABLE IF NOT EXISTS predictions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id     TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cycle_number INT NOT NULL DEFAULT 1,
  innings      INT NOT NULL,
  over         INT NOT NULL,
  bucket       prediction_bucket NOT NULL,
  points       INT,
  scored_at    TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (match_id, user_id, cycle_number, innings, over)
);

CREATE INDEX IF NOT EXISTS idx_predictions_leaderboard
  ON predictions (match_id, user_id)
  WHERE points IS NOT NULL;

CREATE TABLE IF NOT EXISTS chat_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id   TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_name  TEXT NOT NULL,
  text       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_match_time ON chat_messages (match_id, created_at DESC);

CREATE TABLE IF NOT EXISTS innings_summaries (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id     TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  cycle_number INT NOT NULL DEFAULT 1,
  innings      INT NOT NULL,
  summary_text TEXT NOT NULL,
  highlights   JSONB NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (match_id, cycle_number, innings)
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  endpoint   TEXT NOT NULL UNIQUE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
