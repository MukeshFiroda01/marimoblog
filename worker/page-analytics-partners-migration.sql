-- Extend the analytics route allowlist for the public partner media-kit page.
-- Rebuilds the constrained table while preserving all existing first-party aggregates.
CREATE TABLE page_views_v2 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  route TEXT NOT NULL CHECK(route IN ('home','articles','article','news','anime','season','trending','listen','social','community','partners')),
  content_id INTEGER,
  referrer_host TEXT NOT NULL DEFAULT '',
  visitor_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
INSERT INTO page_views_v2(id,route,content_id,referrer_host,visitor_hash,created_at)
SELECT id,route,content_id,referrer_host,visitor_hash,created_at FROM page_views;
DROP TABLE page_views;
ALTER TABLE page_views_v2 RENAME TO page_views;
CREATE INDEX page_views_created ON page_views(created_at);
CREATE INDEX page_views_route_created ON page_views(route,content_id,created_at);
CREATE INDEX page_views_referrer_created ON page_views(referrer_host,created_at);
