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



-- MarimoBlog daily anime quiz. Run once on the PUBLIC D1 database (marimoblog).
-- Stores only Supabase user IDs, public display names, optional character avatar URLs,
-- daily question IDs and answers. Email addresses and access tokens are never stored.
CREATE TABLE IF NOT EXISTS quiz_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prompt TEXT NOT NULL CHECK(length(prompt) BETWEEN 8 AND 300),
  options_json TEXT NOT NULL CHECK(json_valid(options_json)),
  answer_index INTEGER NOT NULL CHECK(answer_index BETWEEN 0 AND 7),
  explanation TEXT NOT NULL DEFAULT '' CHECK(length(explanation)<=600),
  category TEXT NOT NULL DEFAULT 'Anime',
  difficulty TEXT NOT NULL DEFAULT 'easy' CHECK(difficulty IN ('easy','medium','hard')),
  is_published INTEGER NOT NULL DEFAULT 0 CHECK(is_published IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS quiz_questions_public ON quiz_questions(is_published,category,difficulty,id);
CREATE TABLE IF NOT EXISTS quiz_profiles (
  user_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT 'Anime fan',
  avatar_character_name TEXT NOT NULL DEFAULT '',
  avatar_character_url TEXT NOT NULL DEFAULT '',
  total_points INTEGER NOT NULL DEFAULT 0,
  current_streak INTEGER NOT NULL DEFAULT 0,
  longest_streak INTEGER NOT NULL DEFAULT 0,
  last_played_day TEXT,
  leaderboard_opt_in INTEGER NOT NULL DEFAULT 0 CHECK(leaderboard_opt_in IN (0,1)),
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS quiz_profiles_leaderboard ON quiz_profiles(leaderboard_opt_in,total_points DESC);
CREATE TABLE IF NOT EXISTS quiz_daily_sessions (
  session_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  day_key TEXT NOT NULL,
  question_ids TEXT NOT NULL CHECK(json_valid(question_ids)),
  option_orders_json TEXT NOT NULL CHECK(json_valid(option_orders_json)),
  started_at INTEGER NOT NULL,
  answered_count INTEGER NOT NULL DEFAULT 0 CHECK(answered_count BETWEEN 0 AND 5),
  correct_count INTEGER NOT NULL DEFAULT 0 CHECK(correct_count BETWEEN 0 AND 5),
  points INTEGER NOT NULL DEFAULT 0,
  completed_at INTEGER,
  UNIQUE(user_id,day_key)
);
CREATE INDEX IF NOT EXISTS quiz_sessions_user_day ON quiz_daily_sessions(user_id,day_key DESC);
CREATE INDEX IF NOT EXISTS quiz_sessions_leaderboard ON quiz_daily_sessions(completed_at,day_key,points DESC);
CREATE TABLE IF NOT EXISTS quiz_answers (
  session_id TEXT NOT NULL REFERENCES quiz_daily_sessions(session_id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES quiz_questions(id),
  choice_index INTEGER NOT NULL CHECK(choice_index BETWEEN 0 AND 7),
  is_correct INTEGER NOT NULL CHECK(is_correct IN (0,1)),
  answered_at INTEGER NOT NULL,
  PRIMARY KEY(session_id,question_id)
);
CREATE INDEX IF NOT EXISTS quiz_answers_session ON quiz_answers(session_id,answered_at);

INSERT OR IGNORE INTO quiz_questions
(id,prompt,options_json,answer_index,explanation,category,difficulty,is_published,created_at,updated_at)
VALUES
(1,'Which village is Naruto Uzumaki originally from?','["Sunagakure","Konohagakure","Kirigakure","Iwagakure"]',1,'Naruto grows up in Konohagakure, the Hidden Leaf Village.','Naruto','easy',1,unixepoch(),unixepoch()),
(2,'What is Monkey D. Luffy''s biggest dream?','["Become a Marine Admiral","Become the Pirate King","Find the All Blue","Rule the World Government"]',1,'Luffy''s goal is to become the Pirate King.','One Piece','easy',1,unixepoch(),unixepoch()),
(3,'Which Breathing Style does Tanjiro initially learn from Sakonji Urokodaki?','["Flame","Thunder","Water","Wind"]',2,'Urokodaki trains Tanjiro in Water Breathing.','Demon Slayer','easy',1,unixepoch(),unixepoch()),
(4,'What special ability does Anya Forger have?','["Telepathy","Time travel","Invisibility","Super strength"]',0,'Anya can read the thoughts of people around her.','Spy x Family','easy',1,unixepoch(),unixepoch()),
(5,'What is the name of the notebook at the centre of Death Note?','["Life Ledger","Shinigami Book","Death Note","Judgement Diary"]',2,'The notebook is called the Death Note.','Death Note','easy',1,unixepoch(),unixepoch()),
(6,'What is Goku''s Saiyan birth name?','["Vegeta","Kakarot","Bardock","Raditz"]',1,'Goku was born Kakarot, a Saiyan sent to Earth.','Dragon Ball','medium',1,unixepoch(),unixepoch()),
(7,'How does Yuji Itadori become the vessel of Ryomen Sukuna?','["He drinks a cursed potion","He eats one of Sukuna''s fingers","He wins a duel","He inherits a cursed sword"]',1,'Yuji swallows one of Sukuna''s cursed fingers.','Jujutsu Kaisen','easy',1,unixepoch(),unixepoch()),
(8,'Which district is Eren Yeager''s hometown in Attack on Titan?','["Trost","Shiganshina","Stohess","Karanes"]',1,'Eren, Mikasa and Armin grow up in Shiganshina District.','Attack on Titan','medium',1,unixepoch(),unixepoch()),
(9,'What is Roronoa Zoro''s ambition?','["Become Pirate King","Find the One Piece alone","Become the world''s greatest swordsman","Lead the Marines"]',2,'Zoro aims to become the world''s greatest swordsman.','One Piece','easy',1,unixepoch(),unixepoch()),
(10,'What is Kakashi Hatake commonly called because of his Sharingan?','["The Yellow Flash","Copy Ninja","Demon of the Mist","The White Fang"]',1,'Kakashi earned the nickname Copy Ninja for copying techniques with his Sharingan.','Naruto','medium',1,unixepoch(),unixepoch()),
(11,'Who is Nezuko Kamado to Tanjiro?','["His cousin","His younger sister","His mentor","His childhood friend"]',1,'Nezuko is Tanjiro''s younger sister.','Demon Slayer','easy',1,unixepoch(),unixepoch()),
(12,'What is Loid Forger''s codename in the Westalis intelligence service?','["Nightfall","Twilight","Daybreak","Black Swan"]',1,'Loid operates under the codename Twilight.','Spy x Family','easy',1,unixepoch(),unixepoch()),
(13,'What is L''s surname in Death Note?','["Yagami","Near","Lawliet","Mello"]',2,'The detective''s full name is L Lawliet.','Death Note','medium',1,unixepoch(),unixepoch()),
(14,'Which technique is Master Roshi famous for teaching?','["Spirit Bomb","Kamehameha","Final Flash","Special Beam Cannon"]',1,'Master Roshi is known for the Kamehameha wave.','Dragon Ball','easy',1,unixepoch(),unixepoch()),
(15,'What is the name of the Straw Hat Pirates'' ship after the Going Merry?','["Red Force","Thousand Sunny","Polar Tang","Oro Jackson"]',1,'The crew''s ship after the Going Merry is the Thousand Sunny.','One Piece','medium',1,unixepoch(),unixepoch()),
(16,'Which three students form Team 7 at the beginning of Naruto?','["Naruto, Sasuke and Sakura","Naruto, Hinata and Shikamaru","Sasuke, Neji and Rock Lee","Sakura, Ino and Hinata"]',0,'The original Team 7 consists of Naruto, Sasuke and Sakura under Kakashi.','Naruto','easy',1,unixepoch(),unixepoch()),
(17,'Which pair of abilities makes Satoru Gojo especially formidable?','["One For All and Danger Sense","Six Eyes and Limitless","Geass and Sharingan","Bankai and Hollowfication"]',1,'Gojo''s Six Eyes and Limitless technique work together.','Jujutsu Kaisen','medium',1,unixepoch(),unixepoch()),
(18,'Which military branch explores beyond the walls in Attack on Titan?','["Military Police Brigade","Garrison Regiment","Survey Corps","Training Corps"]',2,'The Survey Corps conducts expeditions outside the walls.','Attack on Titan','easy',1,unixepoch(),unixepoch()),
(19,'What are the elite swordsmen of the Demon Slayer Corps called?','["Kage","Hashira","Kagekiri","Onmyoji"]',1,'The Hashira are the highest-ranking swordsmen in the Demon Slayer Corps.','Demon Slayer','easy',1,unixepoch(),unixepoch()),
(20,'What is Yor Forger''s assassin codename?','["Thorn Princess","Nightfall","Crimson Rose","Silent Blade"]',0,'Yor is known in the underworld as the Thorn Princess.','Spy x Family','medium',1,unixepoch(),unixepoch()),
(21,'What is Gon Freecss trying to find at the start of Hunter x Hunter?','["The Dark Continent","His father","A legendary sword","The Phantom Troupe"]',1,'Gon sets out to find his father, Ging Freecss.','Hunter x Hunter','easy',1,unixepoch(),unixepoch()),
(22,'What are the first names of the Elric brothers in Fullmetal Alchemist?','["Edward and Alphonse","Roy and Maes","Ling and Lan Fan","Scar and Yoki"]',0,'The central brothers are Edward and Alphonse Elric.','Fullmetal Alchemist','easy',1,unixepoch(),unixepoch()),
(23,'What role does Ichigo Kurosaki take on in Bleach?','["Soul Reaper","Quincy captain","Hollow king","Bount hunter"]',0,'Ichigo becomes a Substitute Soul Reaper.','Bleach','easy',1,unixepoch(),unixepoch()),
(24,'What is the name of the Quirk passed down to Izuku Midoriya?','["Explosion","Engine","One For All","Half-Cold Half-Hot"]',2,'All Might passes One For All to Midoriya.','My Hero Academia','easy',1,unixepoch(),unixepoch()),
(25,'Which sport does Shoyo Hinata play in Haikyu!!?','["Basketball","Volleyball","Badminton","Handball"]',1,'Hinata is determined to become a great volleyball player.','Haikyu!!','easy',1,unixepoch(),unixepoch());
