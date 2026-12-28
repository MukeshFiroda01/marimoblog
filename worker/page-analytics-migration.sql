-- Privacy-first first-party analytics for an existing MarimoBlog D1 database.
-- Additive and repeatable. Does not alter articles, comments, polls, or existing hit records.
CREATE TABLE IF NOT EXISTS page_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  route TEXT NOT NULL CHECK(route IN ('home','articles','article','news','anime','season','trending','listen','social','community','partners')),
  content_id INTEGER,
  referrer_host TEXT NOT NULL DEFAULT '',
  visitor_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS page_views_created ON page_views(created_at);
CREATE INDEX IF NOT EXISTS page_views_route_created ON page_views(route,content_id,created_at);
CREATE INDEX IF NOT EXISTS page_views_referrer_created ON page_views(referrer_host,created_at);

-- The analytics dashboard also reports recent bridge events and the Worker periodically prunes old hit rows.
CREATE INDEX IF NOT EXISTS hits_by_time ON hits(t);
