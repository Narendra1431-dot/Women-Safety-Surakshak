-- Surakshak — Cloudflare D1 schema (Community posts persistence)
-- Apply: npx wrangler d1 execute surakshak-db --file=worker/schema.sql (remote)
-- Local dev: npx wrangler d1 execute surakshak-db --local --file=worker/schema.sql

CREATE TABLE IF NOT EXISTS community_posts (
  id TEXT PRIMARY KEY,
  incident_id TEXT,
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  is_anonymous INTEGER NOT NULL DEFAULT 0,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  approximate_location TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  helpful_count INTEGER NOT NULL DEFAULT 0,
  outdated_count INTEGER NOT NULL DEFAULT 0,
  report_count INTEGER NOT NULL DEFAULT 0,
  is_hidden INTEGER NOT NULL DEFAULT 0,
  server_timestamp INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_community_posts_timestamp
  ON community_posts (server_timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_community_posts_incident
  ON community_posts (incident_id);

CREATE TABLE IF NOT EXISTS community_incident_dedupe (
  incident_id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES community_posts (id) ON DELETE CASCADE
);
