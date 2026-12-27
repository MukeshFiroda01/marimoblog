create table if not exists articles(id integer primary key, kind text, title text, body text, anime_id integer, created text default (datetime('now')));
create table if not exists comments(id integer primary key, article_id integer, name text, text text, created text default (datetime('now')));
create table if not exists poll(option text primary key, votes integer default 0);
create table if not exists hits(ip text, what text, t integer);
create index if not exists comments_by_article on comments(article_id);
create index if not exists articles_by_anime on articles(anime_id);
create index if not exists hits_by_ip on hits(ip, what, t);
insert or ignore into poll(option) values ('Monogatari: Off & Monster Season'),('Liberated from Paradise'),('Horror Collector');
insert into articles(kind,title,body) select 'News','Welcome to marimoblog','Your first article. Delete it from /admin.html and publish your own.' where not exists(select 1 from articles);
create table if not exists polls(
  id integer primary key,
  title text not null,
  category text not null default 'Community poll',
  starts_at integer not null,
  ends_at integer not null,
  status text not null default 'draft' check(status in ('draft','scheduled','active','closed')),
  created text not null default (datetime('now')),
  check(ends_at>starts_at)
);
create table if not exists poll_options(
  id integer primary key,
  poll_id integer not null references polls(id) on delete cascade,
  label text not null,
  votes integer not null default 0 check(votes>=0),
  position integer not null default 0
);
create index if not exists polls_active_order on polls(status,starts_at desc,id desc,ends_at);
create index if not exists poll_options_by_poll on poll_options(poll_id,position,id);
create table if not exists page_views(
  id integer primary key autoincrement,
  route text not null check(route in ('home','articles','article','news','anime','season','trending','listen','social','community')),
  content_id integer,
  referrer_host text not null default '',
  visitor_hash text not null,
  created_at integer not null
);
create index if not exists page_views_created on page_views(created_at);
create index if not exists page_views_route_created on page_views(route,content_id,created_at);
create index if not exists page_views_referrer_created on page_views(referrer_host,created_at);
create index if not exists hits_by_time on hits(t);
