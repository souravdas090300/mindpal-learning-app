-- MindPal canonical schema (idempotent)
-- Run once in the Supabase SQL Editor (or with `psql`) before deploying.
-- Safe to re-run: every statement uses IF NOT EXISTS.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Core tables (camelCase columns, used by documents / auth / flashcards)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id          TEXT PRIMARY KEY,
  email       TEXT UNIQUE NOT NULL,
  password    TEXT,
  name        TEXT,
  avatar      TEXT,
  "googleId"  TEXT UNIQUE,
  reset_token TEXT,
  reset_token_expiry TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS "googleId" TEXT UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token_expiry TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE UNIQUE INDEX IF NOT EXISTS users_google_id_idx ON users("googleId");
CREATE INDEX IF NOT EXISTS users_email_idx ON users(email);

CREATE TABLE IF NOT EXISTS documents (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  content     TEXT NOT NULL,
  summary     TEXT,
  "userId"    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE documents ADD COLUMN IF NOT EXISTS summary TEXT;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE INDEX IF NOT EXISTS documents_user_idx ON documents("userId");

CREATE TABLE IF NOT EXISTS flashcards (
  id           TEXT PRIMARY KEY,
  question     TEXT NOT NULL,
  answer       TEXT NOT NULL,
  "documentId" TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  "userId"     TEXT REFERENCES users(id) ON DELETE CASCADE,
  "nextReview" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  interval     INTEGER NOT NULL DEFAULT 1,
  "easeFactor" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
  "reviewCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- SM-2 review tracking (used by /api/reviews)
  repetition       INTEGER NOT NULL DEFAULT 0,
  easiness_factor  DOUBLE PRECISION NOT NULL DEFAULT 2.5,
  interval_days    INTEGER NOT NULL DEFAULT 1,
  next_review_date TIMESTAMPTZ,
  last_reviewed_at TIMESTAMPTZ,
  times_reviewed   INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS "userId" TEXT REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS "nextReview" TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS interval INTEGER NOT NULL DEFAULT 1;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS "easeFactor" DOUBLE PRECISION NOT NULL DEFAULT 2.5;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS "reviewCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS repetition INTEGER NOT NULL DEFAULT 0;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS easiness_factor DOUBLE PRECISION NOT NULL DEFAULT 2.5;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS interval_days INTEGER NOT NULL DEFAULT 1;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS next_review_date TIMESTAMPTZ;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS last_reviewed_at TIMESTAMPTZ;
ALTER TABLE flashcards ADD COLUMN IF NOT EXISTS times_reviewed INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS flashcards_document_idx ON flashcards("documentId");
CREATE INDEX IF NOT EXISTS flashcards_user_idx ON flashcards("userId");
CREATE INDEX IF NOT EXISTS flashcards_due_idx ON flashcards(next_review_date, "userId");

-- ---------------------------------------------------------------------------
-- Spaced repetition / analytics (snake_case columns)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS review_sessions (
  id                 TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  flashcard_id       TEXT NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
  quality            INTEGER NOT NULL CHECK (quality >= 0 AND quality <= 5),
  review_date        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  time_spent_seconds INTEGER,
  previous_interval  INTEGER,
  new_interval       INTEGER,
  previous_easiness  DOUBLE PRECISION,
  new_easiness       DOUBLE PRECISION,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS review_sessions_user_idx ON review_sessions(user_id, review_date DESC);
CREATE INDEX IF NOT EXISTS review_sessions_flashcard_idx ON review_sessions(flashcard_id, review_date DESC);

CREATE TABLE IF NOT EXISTS user_stats (
  id                       TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id                  TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  total_reviews            INTEGER NOT NULL DEFAULT 0,
  cards_mastered           INTEGER NOT NULL DEFAULT 0,
  current_streak_days      INTEGER NOT NULL DEFAULT 0,
  longest_streak_days      INTEGER NOT NULL DEFAULT 0,
  last_review_date         DATE,
  total_study_time_seconds INTEGER NOT NULL DEFAULT 0,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Compatibility with older deployments that used shorter stat names.
ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS total_study_time INTEGER NOT NULL DEFAULT 0;
ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS current_streak INTEGER NOT NULL DEFAULT 0;
ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS longest_streak INTEGER NOT NULL DEFAULT 0;

-- ---------------------------------------------------------------------------
-- Collaboration (snake_case columns)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS study_rooms (
  id               TEXT PRIMARY KEY,
  name             TEXT NOT NULL,
  description      TEXT,
  creator_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_public        BOOLEAN NOT NULL DEFAULT TRUE,
  max_participants INTEGER,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS room_participants (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  room_id    TEXT NOT NULL REFERENCES study_rooms(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, user_id)
);

CREATE TABLE IF NOT EXISTS room_messages (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  room_id    TEXT NOT NULL REFERENCES study_rooms(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS room_messages_room_idx ON room_messages(room_id, created_at DESC);

CREATE TABLE IF NOT EXISTS document_shares (
  id                  TEXT PRIMARY KEY,
  document_id         TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  owner_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shared_with_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission          TEXT NOT NULL CHECK (permission IN ('view', 'edit')),
  shared_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (document_id, shared_with_user_id)
);

CREATE INDEX IF NOT EXISTS document_shares_user_idx ON document_shares(shared_with_user_id);

CREATE TABLE IF NOT EXISTS share_links (
  id            TEXT PRIMARY KEY,
  document_id   TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  owner_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  share_token   TEXT UNIQUE NOT NULL,
  permission    TEXT NOT NULL CHECK (permission IN ('view', 'edit')),
  expires_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  access_count  INTEGER NOT NULL DEFAULT 0,
  last_accessed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS share_links_token_idx ON share_links(share_token);

-- ---------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ---------------------------------------------------------------------------
-- The browser can see the Supabase anon key, so no client may read these tables
-- directly. Deliberately create NO policies for anon/authenticated roles: direct
-- anon-key access is denied. The API uses SUPABASE_SERVICE_ROLE_KEY, which
-- bypasses RLS, and enforces authorization with its own JWT middleware.
--
-- Deploy order: deploy the API using the service-role key BEFORE applying this
-- script to a database that previously relied on anon-key access.
-- Also review the Supabase dashboard and remove any pre-existing permissive
-- policies on these tables; ENABLE ROW LEVEL SECURITY does not remove them.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE flashcards ENABLE ROW LEVEL SECURITY;
ALTER TABLE review_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE share_links ENABLE ROW LEVEL SECURITY;

-- Migration complete. If you use `prisma migrate deploy` instead of this SQL,
-- mark this baseline as applied with `prisma migrate resolve --applied <name>`.
