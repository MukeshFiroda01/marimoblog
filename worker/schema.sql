create table if not exists articles(id integer primary key, kind text, title text, body text, anime_id integer, studio_draft_id text, created text default (datetime('now')));
create table if not exists comments(id integer primary key, article_id integer, name text, text text, created text default (datetime('now')));
create table if not exists poll(option text primary key, votes integer default 0);
create table if not exists hits(ip text, what text, t integer);
create index if not exists comments_by_article on comments(article_id);
create index if not exists articles_by_anime on articles(anime_id);
create index if not exists hits_by_ip on hits(ip, what, t);
create index if not exists hits_by_time on hits(t);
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
insert or ignore into poll(option) values ('Monogatari: Off & Monster Season'),('Liberated from Paradise'),('Horror Collector');
insert into articles(kind,title,body) select 'News','Welcome to marimoblog','Your first article. Delete it from /admin.html and publish your own.' where not exists(select 1 from articles);

CREATE UNIQUE INDEX IF NOT EXISTS articles_studio_draft_id ON articles(studio_draft_id);
CREATE TABLE IF NOT EXISTS studio_bridge_nonces (nonce TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS studio_bridge_nonces_created ON studio_bridge_nonces(created_at);

CREATE UNIQUE INDEX IF NOT EXISTS articles_studio_draft_id ON articles(studio_draft_id);

-- MarimoBlog Social + Studio: migration for the EXISTING public D1 database ("marimoblog").
-- Run it ONCE: Cloudflare dashboard -> Storage & Databases -> D1 -> marimoblog -> Console -> paste all -> Execute.
-- Running it a second time is harmless. It only ADDS tables: nothing is dropped, renamed or emptied.

-- 1) Studio bridge: replay protection + a revision counter that tells the 15-minute site build
--    when Studio has edited or deleted something.
CREATE TABLE IF NOT EXISTS studio_nonces (
  nonce_hash TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS studio_nonces_created ON studio_nonces(created_at);
CREATE TABLE IF NOT EXISTS site_rev (id INTEGER PRIMARY KEY CHECK(id=1), n INTEGER NOT NULL DEFAULT 0);
INSERT OR IGNORE INTO site_rev(id,n) VALUES(1,0);

-- 2) Image polls. The old text-only "poll" table is kept untouched; its current results are copied
--    into one archived "Previous community poll" so they stay visible under "Previous polls".
CREATE TABLE IF NOT EXISTS polls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('draft','scheduled','active','closed','archived')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS polls_schedule ON polls(status, starts_at, ends_at);
CREATE TABLE IF NOT EXISTS poll_options (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  poll_id INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  image_url TEXT NOT NULL,
  votes INTEGER NOT NULL DEFAULT 0,
  UNIQUE(poll_id, label)
);
CREATE INDEX IF NOT EXISTS poll_options_poll ON poll_options(poll_id, id);
CREATE TABLE IF NOT EXISTS poll_votes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  poll_id INTEGER NOT NULL,
  option_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS poll_votes_poll ON poll_votes(poll_id, created_at);
INSERT INTO polls(title,category,starts_at,ends_at,status,created_at,updated_at)
SELECT 'Previous community poll','Legacy',0,0,'archived',unixepoch(),unixepoch()
WHERE EXISTS(SELECT 1 FROM poll) AND NOT EXISTS(SELECT 1 FROM polls);
-- (re-running refreshes the copied vote counts of that archived poll, e.g. votes cast just before the Worker swap)
INSERT INTO poll_options(poll_id,label,image_url,votes)
SELECT (SELECT id FROM polls WHERE category='Legacy' ORDER BY id LIMIT 1),option,'',votes FROM poll
WHERE EXISTS(SELECT 1 FROM polls WHERE category='Legacy')
ON CONFLICT(poll_id,label) DO UPDATE SET votes=excluded.votes WHERE poll_options.image_url='';

-- 3) Public directory of external communities (managed from Studio).
CREATE TABLE IF NOT EXISTS community_integrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform TEXT NOT NULL CHECK(platform IN ('discord','telegram','reddit','youtube','other')),
  title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  join_url TEXT NOT NULL, embed_url TEXT,
  section TEXT NOT NULL DEFAULT 'community',
  sort_order INTEGER NOT NULL DEFAULT 100,
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS community_integrations_public ON community_integrations(is_active,sort_order,id);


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
