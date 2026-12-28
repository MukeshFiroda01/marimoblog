-- Optional account-backed anime watchlist sync. Guest watchlists remain browser-local.
-- Apply once in Cloudflare D1 -> marimoblog. Safe to re-run.
CREATE TABLE IF NOT EXISTS reader_anime_watchlist (
  user_id TEXT NOT NULL,
  anime_id INTEGER NOT NULL CHECK(anime_id BETWEEN 1 AND 2147483647),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 240),
  cover TEXT NOT NULL DEFAULT '' CHECK(length(cover) <= 2048),
  status TEXT NOT NULL CHECK(status IN ('Plan to watch','Watching','Completed','On hold','Dropped')),
  rating INTEGER NOT NULL DEFAULT 0 CHECK(rating BETWEEN 0 AND 10),
  note TEXT NOT NULL DEFAULT '' CHECK(length(note) <= 500),
  is_deleted INTEGER NOT NULL DEFAULT 0 CHECK(is_deleted IN (0,1)),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(user_id,anime_id)
);
CREATE INDEX IF NOT EXISTS reader_anime_watchlist_user_updated ON reader_anime_watchlist(user_id,updated_at DESC);
