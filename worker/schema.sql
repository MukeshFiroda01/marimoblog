create table if not exists articles(id integer primary key, kind text, title text, body text, anime_id integer, studio_draft_id text, created text default (datetime('now')));
create table if not exists comments(id integer primary key, article_id integer, name text, text text, created text default (datetime('now')));
create table if not exists poll(option text primary key, votes integer default 0);
create table if not exists hits(ip text, what text, t integer);
create index if not exists comments_by_article on comments(article_id);
create index if not exists articles_by_anime on articles(anime_id);
create index if not exists hits_by_ip on hits(ip, what, t);
insert or ignore into poll(option) values ('Monogatari: Off & Monster Season'),('Liberated from Paradise'),('Horror Collector');
insert into articles(kind,title,body) select 'News','Welcome to marimoblog','Your first article. Delete it from /admin.html and publish your own.' where not exists(select 1 from articles);

CREATE UNIQUE INDEX IF NOT EXISTS articles_studio_draft_id ON articles(studio_draft_id);
CREATE TABLE IF NOT EXISTS studio_bridge_nonces (nonce TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS studio_bridge_nonces_created ON studio_bridge_nonces(created_at);
