-- Public community debates, with server-owned publication and one vote per reader.
CREATE TABLE IF NOT EXISTS reader_debates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  topic TEXT NOT NULL CHECK(length(topic) BETWEEN 8 AND 180),
  series TEXT NOT NULL DEFAULT '' CHECK(length(series)<=100),
  context TEXT NOT NULL DEFAULT '' CHECK(length(context)<=1600),
  for_label TEXT NOT NULL DEFAULT 'For' CHECK(length(for_label)<=60),
  against_label TEXT NOT NULL DEFAULT 'Against' CHECK(length(against_label)<=60),
  spoiler_scope TEXT NOT NULL DEFAULT 'NONE' CHECK(spoiler_scope IN ('NONE','SEASON','SERIES')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','PUBLISHED','REJECTED','HIDDEN')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reader_debates_public ON reader_debates(status,created_at DESC);
CREATE TABLE IF NOT EXISTS reader_debate_votes (
  debate_id INTEGER NOT NULL REFERENCES reader_debates(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  side TEXT NOT NULL CHECK(side IN ('FOR','AGAINST')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(debate_id,user_id)
);
CREATE TABLE IF NOT EXISTS reader_debate_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  debate_id INTEGER NOT NULL REFERENCES reader_debates(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1200),
  spoiler INTEGER NOT NULL DEFAULT 0 CHECK(spoiler IN (0,1)),
  status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK(status IN ('PUBLISHED','HIDDEN')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reader_debate_replies_public ON reader_debate_replies(debate_id,status,created_at);
CREATE TABLE IF NOT EXISTS reader_ugc_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK(content_type IN ('DEBATE','DEBATE_REPLY','TIER_LIST')),
  content_id INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK(reason IN ('SPAM','HARASSMENT','HATE','SPOILERS','MISINFORMATION','OTHER')),
  details TEXT NOT NULL DEFAULT '' CHECK(length(details)<=1000),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','REVIEWING','ACTIONED','DISMISSED')),
  created_at INTEGER NOT NULL,
  UNIQUE(reporter_id,content_type,content_id)
);
CREATE INDEX IF NOT EXISTS reader_ugc_reports_queue ON reader_ugc_reports(status,created_at DESC);

-- Community tier lists are private drafts until explicitly approved for public discovery.
CREATE TABLE IF NOT EXISTS reader_tier_lists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 2 AND 100),
  description TEXT NOT NULL DEFAULT '' CHECK(length(description)<=600),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','PUBLISHED','REJECTED','HIDDEN')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reader_tier_lists_public ON reader_tier_lists(status,updated_at DESC);
CREATE TABLE IF NOT EXISTS reader_tier_list_items (
  list_id INTEGER NOT NULL REFERENCES reader_tier_lists(id) ON DELETE CASCADE,
  media_id INTEGER NOT NULL CHECK(media_id BETWEEN 1 AND 2147483647),
  media_title TEXT NOT NULL CHECK(length(media_title) BETWEEN 1 AND 180),
  tier TEXT NOT NULL CHECK(tier IN ('S','A','B','C','D','F')),
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(list_id,media_id)
);
CREATE TABLE IF NOT EXISTS reader_tier_list_votes (
  list_id INTEGER NOT NULL REFERENCES reader_tier_lists(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(list_id,user_id)
);

-- Daily Detective cases are editorially approved; only answer hashes are stored.
CREATE TABLE IF NOT EXISTS detective_daily_cases (
  day_key TEXT PRIMARY KEY CHECK(length(day_key)=10),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 3 AND 120),
  prompt TEXT NOT NULL CHECK(length(prompt) BETWEEN 10 AND 1200),
  clues_json TEXT NOT NULL CHECK(length(clues_json)<=5000),
  hints_json TEXT NOT NULL CHECK(length(hints_json)<=3000),
  answer_hash TEXT NOT NULL CHECK(length(answer_hash)=20),
  explanation TEXT NOT NULL DEFAULT '' CHECK(length(explanation)<=1200),
  source_url TEXT NOT NULL DEFAULT '' CHECK(length(source_url)<=2048),
  status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK(status IN ('DRAFT','PUBLISHED','RETIRED')),
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS detective_daily_attempts (
  day_key TEXT NOT NULL REFERENCES detective_daily_cases(day_key) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  hints_used INTEGER NOT NULL DEFAULT 0 CHECK(hints_used BETWEEN 0 AND 3),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 10),
  solved INTEGER NOT NULL DEFAULT 0 CHECK(solved IN (0,1)),
  solved_at INTEGER,
  PRIMARY KEY(day_key,user_id)
);

-- Evidence-backed editorial data. Unverified submissions never enter public graph/timeline/mapping results.
CREATE TABLE IF NOT EXISTS anime_story_edges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_media_id INTEGER NOT NULL,
  from_character_id INTEGER NOT NULL,
  to_character_id INTEGER NOT NULL,
  relation TEXT NOT NULL CHECK(relation IN ('FAMILY','FRIEND','RIVAL','ROMANCE','MENTOR','ALLY','ANTAGONIST','OTHER')),
  evidence TEXT NOT NULL CHECK(length(evidence) BETWEEN 20 AND 1200),
  source_title TEXT NOT NULL CHECK(length(source_title) BETWEEN 3 AND 180),
  source_url TEXT NOT NULL CHECK(length(source_url) BETWEEN 8 AND 2048),
  confidence REAL NOT NULL CHECK(confidence BETWEEN 0 AND 1),
  spoiler_level TEXT NOT NULL CHECK(spoiler_level IN ('NONE','SEASON','SERIES')),
  spoiler_scope TEXT NOT NULL DEFAULT '' CHECK(length(spoiler_scope)<=120),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','PUBLISHED','REJECTED')),
  created_at INTEGER NOT NULL,
  UNIQUE(source_media_id,from_character_id,to_character_id,relation,source_url)
);
CREATE INDEX IF NOT EXISTS anime_story_edges_public ON anime_story_edges(source_media_id,status,relation);
CREATE TABLE IF NOT EXISTS manga_episode_mappings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  manga_id INTEGER NOT NULL,
  anime_id INTEGER NOT NULL,
  chapter_start INTEGER NOT NULL CHECK(chapter_start>0),
  chapter_end INTEGER NOT NULL CHECK(chapter_end>=chapter_start),
  episode_start INTEGER NOT NULL CHECK(episode_start>0),
  episode_end INTEGER NOT NULL CHECK(episode_end>=episode_start),
  mapping_type TEXT NOT NULL CHECK(mapping_type IN ('ADAPTS','PARTIAL','OMITS','CHANGES')),
  evidence TEXT NOT NULL CHECK(length(evidence) BETWEEN 20 AND 1200),
  source_title TEXT NOT NULL CHECK(length(source_title) BETWEEN 3 AND 180),
  source_url TEXT NOT NULL CHECK(length(source_url) BETWEEN 8 AND 2048),
  confidence REAL NOT NULL CHECK(confidence BETWEEN 0 AND 1),
  spoiler_level TEXT NOT NULL CHECK(spoiler_level IN ('NONE','SEASON','SERIES')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','PUBLISHED','REJECTED')),
  created_at INTEGER NOT NULL,
  UNIQUE(manga_id,anime_id,chapter_start,chapter_end,episode_start,episode_end,source_url)
);
CREATE INDEX IF NOT EXISTS manga_episode_mappings_public ON manga_episode_mappings(manga_id,anime_id,status,chapter_start);
CREATE TABLE IF NOT EXISTS anime_timeline_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  franchise_key TEXT NOT NULL CHECK(length(franchise_key) BETWEEN 2 AND 100),
  media_id INTEGER NOT NULL,
  media_title TEXT NOT NULL CHECK(length(media_title) BETWEEN 1 AND 180),
  order_type TEXT NOT NULL CHECK(order_type IN ('RELEASE','CHRONOLOGICAL','WATCH_ORDER')),
  position INTEGER NOT NULL CHECK(position>0),
  notes TEXT NOT NULL DEFAULT '' CHECK(length(notes)<=1000),
  source_title TEXT NOT NULL CHECK(length(source_title) BETWEEN 3 AND 180),
  source_url TEXT NOT NULL CHECK(length(source_url) BETWEEN 8 AND 2048),
  spoiler_level TEXT NOT NULL CHECK(spoiler_level IN ('NONE','SEASON','SERIES')),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','PUBLISHED','REJECTED')),
  created_at INTEGER NOT NULL,
  UNIQUE(franchise_key,media_id,order_type)
);
CREATE INDEX IF NOT EXISTS anime_timeline_public ON anime_timeline_entries(franchise_key,order_type,status,position);
CREATE TABLE IF NOT EXISTS reader_graph_workspaces (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 2 AND 100),
  filters_json TEXT NOT NULL CHECK(length(filters_json)<=5000),
  path_json TEXT NOT NULL CHECK(length(path_json)<=5000),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reader_graph_workspaces_user ON reader_graph_workspaces(user_id,updated_at DESC);

-- Creator submissions remain private until the existing Studio editorial pipeline publishes them.
CREATE TABLE IF NOT EXISTS creator_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'News' CHECK(length(kind) BETWEEN 1 AND 30),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 60000),
  anime_id INTEGER,
  status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK(status IN ('SUBMITTED','IN_REVIEW','APPROVED','REJECTED','PUBLISHED')),
  studio_draft_id TEXT,
  public_article_id INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS creator_submissions_user ON creator_submissions(user_id,updated_at DESC);
CREATE INDEX IF NOT EXISTS creator_submissions_public_article ON creator_submissions(public_article_id,status);
