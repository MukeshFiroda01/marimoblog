-- Apply to the existing public MarimoBlog D1 database.
-- Studio's private monetization migration is separate; never apply that to public D1.

-- Publicly visible, admin-approved monetization offers. Payment details are never stored here.
CREATE TABLE IF NOT EXISTS monetization_offers (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('affiliate','sponsor','ad','digital_product','membership','support')),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
  partner TEXT NOT NULL DEFAULT '' CHECK(length(partner)<=120),
  destination_url TEXT NOT NULL CHECK(length(destination_url)<=2048),
  disclosure TEXT NOT NULL CHECK(length(disclosure) BETWEEN 10 AND 500),
  placement TEXT NOT NULL CHECK(placement IN ('resource-card','article-inline','article-footer','sidebar','sponsor-page')),
  status TEXT NOT NULL CHECK(status IN ('active','paused','archived')),
  starts_at INTEGER,
  ends_at INTEGER,
  updated_at INTEGER NOT NULL,
  CHECK(ends_at IS NULL OR starts_at IS NULL OR ends_at>starts_at)
);
CREATE INDEX IF NOT EXISTS monetization_offers_public ON monetization_offers(status,placement,updated_at DESC);
CREATE TABLE IF NOT EXISTS monetization_clicks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  offer_id TEXT NOT NULL,
  placement TEXT NOT NULL,
  route TEXT NOT NULL,
  content_id INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS monetization_clicks_offer_date ON monetization_clicks(offer_id,created_at DESC);
CREATE INDEX IF NOT EXISTS monetization_clicks_date ON monetization_clicks(created_at DESC);
