-- Additive scheduled-poll schema for the /api/poll contract used by site/quizzes/index.html.
-- Apply only to the public MarimoBlog D1 database after explicit approval.
-- Existing legacy poll(option,votes) rows are retained for older export consumers.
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
drop index if exists polls_active_window;
drop index if exists polls_schedule;
create index if not exists poll_options_by_poll on poll_options(poll_id,position,id);
