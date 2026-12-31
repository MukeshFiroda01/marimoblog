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

-- Public reader follows and anime/manga reviews.
CREATE TABLE IF NOT EXISTS reader_follows (
  follower_id TEXT NOT NULL,
  following_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);
CREATE INDEX IF NOT EXISTS reader_follows_followers ON reader_follows(following_id, created_at DESC, follower_id);
CREATE INDEX IF NOT EXISTS reader_follows_following ON reader_follows(follower_id, created_at DESC, following_id);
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
CREATE INDEX IF NOT EXISTS reader_reviews_media ON reader_reviews(media_type, media_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS reader_reviews_user ON reader_reviews(user_id, updated_at DESC);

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


-- Expanded starter pool: keeps the no-repeat window useful beyond the first few days.
INSERT OR IGNORE INTO quiz_questions
(id,prompt,options_json,answer_index,explanation,category,difficulty,is_published,created_at,updated_at)
VALUES
(26,'What is the name of the Hunter x Hunter technique that lets users manipulate life energy?','["Nen","Alchemy","Chakra","Reiatsu"]',0,'Nen is the technique for controlling and using one''s life energy.','Hunter x Hunter','medium',1,unixepoch(),unixepoch()),
(27,'What title does Edward Elric earn as a State Alchemist?','["Crimson Alchemist","Flame Alchemist","Fullmetal Alchemist","Silver Alchemist"]',2,'Edward is known as the Fullmetal Alchemist.','Fullmetal Alchemist','easy',1,unixepoch(),unixepoch()),
(28,'What is the name of the organization that Rukia belongs to in Bleach?','["Survey Corps","Soul Society","Phantom Troupe","Black Bulls"]',1,'Rukia is a Soul Reaper associated with the Soul Society.','Bleach','medium',1,unixepoch(),unixepoch()),
(29,'Which school does Izuku Midoriya attend to train as a hero?','["Shiketsu High","U.A. High School","Kyoto Jujutsu High","Karasuno High"]',1,'Midoriya attends U.A. High School, a leading hero academy.','My Hero Academia','easy',1,unixepoch(),unixepoch()),
(30,'Which high school team does Shoyo Hinata play for?','["Nekoma","Aoba Johsai","Karasuno","Shiratorizawa"]',2,'Hinata joins Karasuno High''s volleyball team.','Haikyu!!','easy',1,unixepoch(),unixepoch()),
(31,'What is Frieren''s race?','["Demon","Elf","Dwarf","Human"]',1,'Frieren is an elf mage with an exceptionally long lifespan.','Frieren','easy',1,unixepoch(),unixepoch()),
(32,'What is the name of Denji''s devil companion in Chainsaw Man?','["Power","Beam","Pochita","Makima"]',2,'Pochita is the Chainsaw Devil who becomes Denji''s heart.','Chainsaw Man','easy',1,unixepoch(),unixepoch()),
(33,'What is the name of the first JoJo protagonist?','["Joseph Joestar","Jotaro Kujo","Jonathan Joestar","Josuke Higashikata"]',2,'Jonathan Joestar is the protagonist of Phantom Blood.','JoJo''s Bizarre Adventure','medium',1,unixepoch(),unixepoch()),
(34,'What is unusual about Asta in Black Clover?','["He has two grimoires","He was born without magic","He can stop time","He is a royal elf"]',1,'Asta is born without magic and later wields anti-magic.','Black Clover','easy',1,unixepoch(),unixepoch()),
(35,'Who is Shigeo ''Mob'' Kageyama''s self-proclaimed psychic mentor?','["Teruki Hanazawa","Dimple","Arataka Reigen","Ritsu Kageyama"]',2,'Reigen is Mob''s mentor and runs the Spirits and Such Consultation Office.','Mob Psycho 100','medium',1,unixepoch(),unixepoch()),
(36,'What is Senku Ishigami determined to rebuild in Dr. Stone?','["The Roman Empire","Human civilization through science","A space station","The world''s strongest army"]',1,'Senku uses science to rebuild civilization after humanity is petrified.','Dr. Stone','easy',1,unixepoch(),unixepoch()),
(37,'What is Saitama''s hero motivation in One-Punch Man?','["To become king","To be a hero for fun","To avenge his village","To find a cure"]',1,'Saitama says he became a hero for fun.','One-Punch Man','easy',1,unixepoch(),unixepoch()),
(38,'Who is Thorfinn''s father in Vinland Saga?','["Askeladd","Canute","Thors","Thorkell"]',2,'Thors is Thorfinn''s father and a legendary warrior.','Vinland Saga','medium',1,unixepoch(),unixepoch()),
(39,'What sport is the focus of Blue Lock?','["Basketball","Football (soccer)","Rugby","Baseball"]',1,'Blue Lock is a project to develop Japan''s ultimate striker in football.','Blue Lock','easy',1,unixepoch(),unixepoch()),
(40,'What hunter rank does Sung Jinwoo initially receive in Solo Leveling?','["S-Rank","A-Rank","E-Rank","National Level"]',2,'Jinwoo begins as an E-Rank hunter, widely regarded as exceptionally weak.','Solo Leveling','medium',1,unixepoch(),unixepoch()),
(41,'What is the name of the swordsmith-forged blades used by Demon Slayer Corps members?','["Zanpakuto","Nichirin blades","Dragon Slayers","Cursed Tools"]',1,'Demon Slayers use Nichirin blades, made from special ore exposed to sunlight.','Demon Slayer','medium',1,unixepoch(),unixepoch()),
(42,'What does Gaara famously control in Naruto?','["Lightning","Sand","Ice","Wood"]',1,'Gaara manipulates sand, often using the gourd he carries.','Naruto','easy',1,unixepoch(),unixepoch()),
(43,'What is a common consequence of eating a Devil Fruit in One Piece?','["You lose the ability to swim","You become a Marine","You lose your memory","You can only eat one meal a day"]',0,'Devil Fruit users gain special abilities but lose the ability to swim.','One Piece','medium',1,unixepoch(),unixepoch()),
(44,'What is Vegeta''s royal title in Dragon Ball?','["King of Earth","Prince of all Saiyans","Grand Kai","Supreme Guardian"]',1,'Vegeta is the Prince of the Saiyan race.','Dragon Ball','easy',1,unixepoch(),unixepoch()),
(45,'What is the name of Satoru Gojo''s Domain Expansion?','["Malevolent Shrine","Unlimited Void","Chimera Shadow Garden","Idle Death Gamble"]',1,'Gojo''s Domain Expansion is Unlimited Void.','Jujutsu Kaisen','hard',1,unixepoch(),unixepoch()),
(46,'Which character is known as humanity''s strongest soldier in Attack on Titan?','["Erwin Smith","Jean Kirstein","Levi Ackerman","Reiner Braun"]',2,'Levi Ackerman is widely known as humanity''s strongest soldier.','Attack on Titan','easy',1,unixepoch(),unixepoch()),
(47,'What special ability does Bond Forger have in Spy x Family?','["Read minds","See the future","Turn invisible","Control electricity"]',1,'Bond can see glimpses of future events.','Spy x Family','easy',1,unixepoch(),unixepoch()),
(48,'Who leads the hero party that Frieren travels with in her memories?','["Stark","Himmel","Heiter","Eisen"]',1,'Himmel is the hero who led the party that defeated the Demon King.','Frieren','medium',1,unixepoch(),unixepoch()),
(49,'What is the name of Sasuke''s clan in Naruto?','["Hyuga","Nara","Uchiha","Akimichi"]',2,'Sasuke belongs to the Uchiha clan.','Naruto','easy',1,unixepoch(),unixepoch()),
(50,'What role does Sanji serve aboard the Straw Hat Pirates'' ship?','["Navigator","Cook","Doctor","Shipwright"]',1,'Sanji is the crew''s cook and a skilled fighter.','One Piece','easy',1,unixepoch(),unixepoch());

-- Optional account-backed library sync. Guest libraries remain browser-local.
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

-- Server-owned membership and identity entitlements. Creator tools imply Premium at read time; verification is independent.
CREATE TABLE IF NOT EXISTS reader_entitlements (
  user_id TEXT NOT NULL,
  entitlement TEXT NOT NULL CHECK(entitlement IN ('premium','creator_tools','verified_badge')),
  status TEXT NOT NULL CHECK(status IN ('active','revoked')),
  source TEXT NOT NULL CHECK(source IN ('manual','complimentary','payment','creator_approval','identity_review')),
  starts_at INTEGER NOT NULL,
  expires_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(user_id,entitlement),
  CHECK(expires_at IS NULL OR expires_at > starts_at)
);
CREATE INDEX IF NOT EXISTS reader_entitlements_active ON reader_entitlements(user_id,status,starts_at,expires_at);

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
