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


-- Reader safety controls and private user-submitted reports.
CREATE TABLE IF NOT EXISTS reader_blocks (
  blocker_id TEXT NOT NULL,
  blocked_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS reader_blocks_blocked
  ON reader_blocks(blocked_id, blocker_id);

CREATE TABLE IF NOT EXISTS reader_content_reports (
  report_id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id TEXT NOT NULL,
  target_user_id TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK(content_type IN ('PROFILE','REVIEW')),
  media_type TEXT CHECK(media_type IN ('ANIME','MANGA')),
  media_id INTEGER CHECK(media_id BETWEEN 1 AND 2147483647),
  reason TEXT NOT NULL CHECK(reason IN ('SPAM','HARASSMENT','HATE','SEXUAL_CONTENT','VIOLENCE','MISINFORMATION','OTHER')),
  details TEXT NOT NULL DEFAULT '' CHECK(length(details) <= 1000),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','REVIEWING','ACTIONED','DISMISSED')),
  created_at INTEGER NOT NULL,
  CHECK ((content_type='PROFILE' AND media_type IS NULL AND media_id IS NULL)
      OR (content_type='REVIEW' AND media_type IS NOT NULL AND media_id IS NOT NULL)),
  CHECK (reporter_id <> target_user_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS reader_reports_profile_once
  ON reader_content_reports(reporter_id,target_user_id)
  WHERE content_type='PROFILE';
CREATE UNIQUE INDEX IF NOT EXISTS reader_reports_review_once
  ON reader_content_reports(reporter_id,target_user_id,media_type,media_id)
  WHERE content_type='REVIEW';
CREATE INDEX IF NOT EXISTS reader_reports_queue
  ON reader_content_reports(status,created_at DESC);


-- Private Studio moderation action history.
CREATE TABLE IF NOT EXISTS reader_report_actions (
  action_id INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id INTEGER NOT NULL,
  from_status TEXT NOT NULL CHECK(from_status IN ('OPEN','REVIEWING')),
  to_status TEXT NOT NULL CHECK(to_status IN ('REVIEWING','ACTIONED','DISMISSED')),
  note TEXT NOT NULL DEFAULT '' CHECK(length(note) <= 1000),
  actor TEXT NOT NULL DEFAULT 'studio_admin' CHECK(actor='studio_admin'),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reader_report_actions_report ON reader_report_actions(report_id,created_at DESC);


-- Pull-based reader notifications avoid one write per follower on review publication.
CREATE TABLE IF NOT EXISTS reader_notification_events (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipient_id TEXT,
  actor_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK(event_type IN ('FOLLOW','REVIEW')),
  media_type TEXT CHECK(media_type IN ('ANIME','MANGA')),
  media_id INTEGER CHECK(media_id BETWEEN 1 AND 2147483647),
  title TEXT NOT NULL DEFAULT '' CHECK(length(title) <= 240),
  created_at INTEGER NOT NULL,
  CHECK ((event_type='FOLLOW' AND recipient_id IS NOT NULL AND media_type IS NULL AND media_id IS NULL)
      OR (event_type='REVIEW' AND recipient_id IS NULL AND media_type IS NOT NULL AND media_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS reader_notification_recipient ON reader_notification_events(recipient_id,event_id DESC);
CREATE INDEX IF NOT EXISTS reader_notification_actor ON reader_notification_events(actor_id,event_id DESC);
CREATE TABLE IF NOT EXISTS reader_notification_reads (
  reader_id TEXT NOT NULL,
  event_id INTEGER NOT NULL,
  read_at INTEGER NOT NULL,
  PRIMARY KEY(reader_id,event_id)
);
CREATE INDEX IF NOT EXISTS reader_notification_reads_event ON reader_notification_reads(event_id);
