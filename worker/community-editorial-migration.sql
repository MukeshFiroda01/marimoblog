-- Community, curated anime knowledge, Detective, graph workspaces and Creator workflow.
-- Additive migration: no existing reader or article data is rewritten.
CREATE TABLE IF NOT EXISTS community_debates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  creator_id TEXT NOT NULL,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 8 AND 180),
  anime_title TEXT NOT NULL DEFAULT '' CHECK(length(anime_title)<=120),
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','locked','hidden')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS community_debates_public ON community_debates(status,created_at DESC);
CREATE TABLE IF NOT EXISTS community_debate_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  debate_id INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  side TEXT NOT NULL CHECK(side IN ('PRO','CON')),
  body TEXT NOT NULL CHECK(length(body) BETWEEN 20 AND 3000),
  spoiler INTEGER NOT NULL DEFAULT 0 CHECK(spoiler IN (0,1)),
  status TEXT NOT NULL DEFAULT 'visible' CHECK(status IN ('visible','hidden')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(debate_id,user_id,side)
);
CREATE INDEX IF NOT EXISTS community_debate_posts_public ON community_debate_posts(debate_id,status,created_at);
CREATE TABLE IF NOT EXISTS community_debate_votes (
  debate_id INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  side TEXT NOT NULL CHECK(side IN ('PRO','CON')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(debate_id,user_id)
);
CREATE TABLE IF NOT EXISTS community_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK(target_type IN ('DEBATE','DEBATE_POST','DEBATE_REPLY','TIER_LIST')),
  target_id INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK(reason IN ('SPAM','HARASSMENT','HATE','MISINFORMATION','SPOILERS','OTHER')),
  details TEXT NOT NULL DEFAULT '' CHECK(length(details)<=1000),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','REVIEWING','ACTIONED','DISMISSED')),
  created_at INTEGER NOT NULL,
  UNIQUE(reporter_id,target_type,target_id)
);
CREATE INDEX IF NOT EXISTS community_reports_queue ON community_reports(status,created_at DESC);

CREATE TABLE IF NOT EXISTS community_tier_lists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  creator_id TEXT NOT NULL,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 2 AND 120),
  description TEXT NOT NULL DEFAULT '' CHECK(length(description)<=500),
  visibility TEXT NOT NULL DEFAULT 'public' CHECK(visibility IN ('public','private')),
  status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft','published','hidden')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS community_tier_lists_public ON community_tier_lists(status,visibility,updated_at DESC);
CREATE TABLE IF NOT EXISTS community_tier_list_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  list_id INTEGER NOT NULL,
  media_id INTEGER NOT NULL CHECK(media_id BETWEEN 1 AND 2147483647),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 180),
  tier TEXT NOT NULL CHECK(tier IN ('S','A','B','C','D','F')),
  position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 199),
  note TEXT NOT NULL DEFAULT '' CHECK(length(note)<=300),
  UNIQUE(list_id,media_id),
  UNIQUE(list_id,position)
);
CREATE INDEX IF NOT EXISTS community_tier_items_order ON community_tier_list_items(list_id,tier,position);
CREATE TABLE IF NOT EXISTS community_tier_list_votes (
  list_id INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  value INTEGER NOT NULL DEFAULT 1 CHECK(value=1),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(list_id,user_id)
);

CREATE TABLE IF NOT EXISTS detective_daily_cases (
  day_key TEXT PRIMARY KEY CHECK(length(day_key)=10),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 3 AND 120),
  clues_json TEXT NOT NULL CHECK(length(clues_json)<=6000),
  hints_json TEXT NOT NULL CHECK(length(hints_json)<=4000),
  answer_media_id INTEGER NOT NULL CHECK(answer_media_id BETWEEN 1 AND 2147483647),
  answer_title TEXT NOT NULL CHECK(length(answer_title) BETWEEN 1 AND 180),
  explanation TEXT NOT NULL CHECK(length(explanation) BETWEEN 10 AND 1500),
  source_title TEXT NOT NULL CHECK(length(source_title) BETWEEN 1 AND 180),
  source_url TEXT NOT NULL CHECK(length(source_url) BETWEEN 12 AND 2048),
  status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft','published','archived')),
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS detective_daily_scores (
  day_key TEXT NOT NULL,
  user_id TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 20),
  hints_used INTEGER NOT NULL DEFAULT 0 CHECK(hints_used BETWEEN 0 AND 10),
  points INTEGER NOT NULL DEFAULT 0 CHECK(points BETWEEN 0 AND 1000),
  solved_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(day_key,user_id)
);
CREATE INDEX IF NOT EXISTS detective_leaderboard ON detective_daily_scores(day_key,points DESC,solved_at);

CREATE TABLE IF NOT EXISTS anime_character_relationships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  anime_id INTEGER NOT NULL,
  character_a_id INTEGER NOT NULL,
  character_a_name TEXT NOT NULL CHECK(length(character_a_name) BETWEEN 1 AND 120),
  character_b_id INTEGER NOT NULL,
  character_b_name TEXT NOT NULL CHECK(length(character_b_name) BETWEEN 1 AND 120),
  relation_type TEXT NOT NULL CHECK(relation_type IN ('family','friendship','rivalry','romance','mentorship','alliance','antagonism','other')),
  notes TEXT NOT NULL DEFAULT '' CHECK(length(notes)<=1200),
  evidence_note TEXT NOT NULL DEFAULT '' CHECK(length(evidence_note)<=1000),
  source_license TEXT NOT NULL DEFAULT 'unknown' CHECK(source_license IN ('unknown','CC0-1.0','ODbL-1.0')),
  source_credit TEXT NOT NULL DEFAULT '' CHECK(length(source_credit)<=300),
  source_title TEXT NOT NULL CHECK(length(source_title) BETWEEN 1 AND 180),
  source_url TEXT NOT NULL CHECK(length(source_url) BETWEEN 12 AND 2048),
  spoiler_level TEXT NOT NULL CHECK(spoiler_level IN ('none','mild','major')),
  season_number INTEGER,
  episode_number INTEGER,
  confidence REAL NOT NULL CHECK(confidence BETWEEN 0 AND 1),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','rejected')),
  updated_at INTEGER NOT NULL,
  CHECK(character_a_id<>character_b_id),
  UNIQUE(anime_id,character_a_id,character_b_id,relation_type,source_url)
);
CREATE INDEX IF NOT EXISTS anime_relationships_public ON anime_character_relationships(anime_id,status,spoiler_level);

CREATE TABLE IF NOT EXISTS manga_episode_mappings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  manga_id INTEGER NOT NULL,
  anime_id INTEGER NOT NULL,
  chapter_start INTEGER NOT NULL CHECK(chapter_start>0),
  chapter_end INTEGER NOT NULL CHECK(chapter_end>=chapter_start),
  episode_start INTEGER NOT NULL CHECK(episode_start>0),
  episode_end INTEGER NOT NULL CHECK(episode_end>=episode_start),
  mapping_type TEXT NOT NULL CHECK(mapping_type IN ('exact','approximate','partial')),
  source_title TEXT NOT NULL CHECK(length(source_title) BETWEEN 1 AND 180),
  source_url TEXT NOT NULL CHECK(length(source_url) BETWEEN 12 AND 2048),
  evidence_note TEXT NOT NULL DEFAULT '' CHECK(length(evidence_note)<=1000),
  spoiler_level TEXT NOT NULL CHECK(spoiler_level IN ('none','mild','major')),
  confidence REAL NOT NULL CHECK(confidence BETWEEN 0 AND 1),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','rejected')),
  updated_at INTEGER NOT NULL,
  UNIQUE(manga_id,anime_id,chapter_start,chapter_end,episode_start,episode_end,source_url)
);
CREATE INDEX IF NOT EXISTS manga_mapping_public ON manga_episode_mappings(manga_id,status,chapter_start);
CREATE TABLE IF NOT EXISTS manga_scene_differences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  manga_id INTEGER NOT NULL,
  anime_id INTEGER NOT NULL,
  chapter_number INTEGER NOT NULL CHECK(chapter_number>0),
  episode_number INTEGER NOT NULL CHECK(episode_number>0),
  difference_type TEXT NOT NULL CHECK(difference_type IN ('omitted','added','reordered','changed','expanded','censored')),
  summary TEXT NOT NULL CHECK(length(summary) BETWEEN 10 AND 1200),
  source_title TEXT NOT NULL CHECK(length(source_title) BETWEEN 1 AND 180),
  source_url TEXT NOT NULL CHECK(length(source_url) BETWEEN 12 AND 2048),
  evidence_note TEXT NOT NULL DEFAULT '' CHECK(length(evidence_note)<=1000),
  spoiler_level TEXT NOT NULL CHECK(spoiler_level IN ('none','mild','major')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','rejected')),
  updated_at INTEGER NOT NULL,
  UNIQUE(manga_id,anime_id,chapter_number,episode_number,difference_type,source_url)
);
CREATE INDEX IF NOT EXISTS manga_differences_public ON manga_scene_differences(manga_id,status,chapter_number);

CREATE TABLE IF NOT EXISTS anime_franchise_timelines (
  franchise_id INTEGER PRIMARY KEY,
  franchise_title TEXT NOT NULL CHECK(length(franchise_title) BETWEEN 1 AND 160),
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS anime_timeline_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  franchise_id INTEGER NOT NULL,
  media_id INTEGER NOT NULL,
  media_title TEXT NOT NULL CHECK(length(media_title) BETWEEN 1 AND 180),
  media_type TEXT NOT NULL CHECK(media_type IN ('ANIME','MANGA','MOVIE','OVA','SPECIAL','OTHER')),
  release_date TEXT NOT NULL DEFAULT '',
  watch_order INTEGER NOT NULL CHECK(watch_order BETWEEN 1 AND 500),
  chronology_note TEXT NOT NULL DEFAULT '' CHECK(length(chronology_note)<=800),
  evidence_note TEXT NOT NULL DEFAULT '' CHECK(length(evidence_note)<=1000),
  source_title TEXT NOT NULL CHECK(length(source_title) BETWEEN 1 AND 180),
  source_url TEXT NOT NULL CHECK(length(source_url) BETWEEN 12 AND 2048),
  spoiler_level TEXT NOT NULL CHECK(spoiler_level IN ('none','mild','major')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','rejected')),
  updated_at INTEGER NOT NULL,
  UNIQUE(franchise_id,media_id)
);
CREATE INDEX IF NOT EXISTS anime_timeline_public ON anime_timeline_entries(franchise_id,status,watch_order);

CREATE TABLE IF NOT EXISTS reader_graph_paths (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  anime_id INTEGER NOT NULL,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
  path_json TEXT NOT NULL CHECK(length(path_json)<=12000),
  spoiler_level TEXT NOT NULL DEFAULT 'none' CHECK(spoiler_level IN ('none','mild','major')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(user_id,anime_id,title)
);
CREATE INDEX IF NOT EXISTS reader_graph_paths_user ON reader_graph_paths(user_id,anime_id,updated_at DESC);

CREATE TABLE IF NOT EXISTS creator_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 5 AND 200),
  kind TEXT NOT NULL CHECK(kind IN ('News','Article','Review','Analysis','Guide')),
  body TEXT NOT NULL CHECK(length(body) BETWEEN 100 AND 60000),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','in_review','published','rejected')),
  studio_draft_id TEXT,
  article_id INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS creator_submissions_user ON creator_submissions(user_id,updated_at DESC);
CREATE INDEX IF NOT EXISTS creator_submissions_queue ON creator_submissions(status,created_at);
CREATE TABLE IF NOT EXISTS creator_article_owners (
  article_id INTEGER PRIMARY KEY,
  user_id TEXT NOT NULL,
  submission_id INTEGER,
  linked_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS creator_article_owner_user ON creator_article_owners(user_id,article_id);

CREATE TABLE IF NOT EXISTS community_debate_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK(length(body) BETWEEN 10 AND 1500),
  spoiler INTEGER NOT NULL DEFAULT 0 CHECK(spoiler IN (0,1)),
  status TEXT NOT NULL DEFAULT 'visible' CHECK(status IN ('visible','hidden')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS community_debate_replies_public ON community_debate_replies(post_id,status,created_at);
