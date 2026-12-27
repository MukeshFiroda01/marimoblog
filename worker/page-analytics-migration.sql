-- Privacy-first pageview analytics for an existing public MarimoBlog D1 database.
-- Additive and repeatable. Does not alter article, comment, poll or legacy hit data.
CREATE TABLE IF NOT EXISTS page_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  route TEXT NOT NULL CHECK(route IN ('home','articles','article','news','anime','season','trending','listen','social','community')),
  content_id INTEGER,
  referrer_host TEXT NOT NULL DEFAULT '',
  visitor_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS page_views_created ON page_views(created_at);
CREATE INDEX IF NOT EXISTS page_views_route_created ON page_views(route,content_id,created_at);
CREATE INDEX IF NOT EXISTS page_views_referrer_created ON page_views(referrer_host,created_at);
CREATE INDEX IF NOT EXISTS hits_by_time ON hits(t);
