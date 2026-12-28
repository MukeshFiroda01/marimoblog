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
