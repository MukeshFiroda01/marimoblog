-- Optional account-backed My Library sync for the existing PUBLIC D1 database.
-- Apply once in Cloudflare D1 -> marimoblog. Safe to re-run; existing browser-local libraries are untouched.
CREATE TABLE IF NOT EXISTS reader_library_items (
  user_id TEXT NOT NULL,
  url TEXT NOT NULL CHECK(length(url) BETWEEN 9 AND 2048),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 240),
  provider TEXT NOT NULL CHECK(provider IN ('youtube','spotify','soundcloud','twitch','article','external')),
  saved_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(user_id,url)
);
CREATE INDEX IF NOT EXISTS reader_library_user_saved ON reader_library_items(user_id,saved_at DESC);
