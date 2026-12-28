-- Reader social graph and public anime/manga reviews.
-- Apply to the public D1 database only after the feature PR is reviewed.
-- Safe to re-run; existing reader data is not changed.
CREATE TABLE IF NOT EXISTS reader_follows (
  follower_id TEXT NOT NULL,
  following_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);
CREATE INDEX IF NOT EXISTS reader_follows_followers
  ON reader_follows(following_id, created_at DESC, follower_id);
CREATE INDEX IF NOT EXISTS reader_follows_following
  ON reader_follows(follower_id, created_at DESC, following_id);

CREATE TABLE IF NOT EXISTS reader_reviews (
  user_id TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK(media_type IN ('ANIME','MANGA')),
  media_id INTEGER NOT NULL CHECK(media_id BETWEEN 1 AND 2147483647),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 240),
  cover TEXT NOT NULL DEFAULT '' CHECK(length(cover) <= 2048),
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 10),
  review TEXT NOT NULL DEFAULT '' CHECK(length(review) <= 2000),
  spoiler INTEGER NOT NULL DEFAULT 0 CHECK(spoiler IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(user_id, media_type, media_id)
);
CREATE INDEX IF NOT EXISTS reader_reviews_media
  ON reader_reviews(media_type, media_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS reader_reviews_user
  ON reader_reviews(user_id, updated_at DESC);
