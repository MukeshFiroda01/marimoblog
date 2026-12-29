-- One-time additive migration for the existing public MarimoBlog D1 database.
-- Apply AFTER page-analytics-migration.sql and BEFORE deploying the Worker that writes
-- article_read events. Existing page-view rows remain event_type='page_view'.
-- This migration is intentionally one-time: do not execute it a second time.
ALTER TABLE page_views ADD COLUMN event_type TEXT NOT NULL DEFAULT 'page_view'
  CHECK(event_type IN ('page_view','article_read'));
ALTER TABLE page_views ADD COLUMN progress_bucket INTEGER
  CHECK(progress_bucket IS NULL OR progress_bucket IN (25,50,75,90,100));
ALTER TABLE page_views ADD COLUMN duration_seconds INTEGER
  CHECK(duration_seconds IS NULL OR duration_seconds BETWEEN 0 AND 1800);
ALTER TABLE page_views ADD COLUMN session_id TEXT;
CREATE INDEX IF NOT EXISTS page_views_event_created ON page_views(event_type,created_at);
CREATE UNIQUE INDEX IF NOT EXISTS page_views_session_event
  ON page_views(session_id,event_type) WHERE session_id IS NOT NULL;
