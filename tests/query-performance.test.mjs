import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';

const root = new URL('../', import.meta.url).pathname;
const schema = fs.readFileSync(root + 'worker/schema.sql', 'utf8');
const legacySchema = fs.readFileSync(root + 'tests/fixtures/original-schema.sql', 'utf8');
const worker = fs.readFileSync(root + 'worker/worker.js', 'utf8');

// Keep the EXPLAIN assertions tied to the two SQL shapes actually used by the
// public comments endpoint: its first page and its cursor-paginated pages.
const firstPageQuery = 'SELECT id,name,text,created FROM comments WHERE article_id=? ORDER BY id DESC LIMIT ?';
const cursorPageQuery = 'SELECT id,name,text,created FROM comments WHERE article_id=? AND id<? ORDER BY id DESC LIMIT ?';

function assertProductionQueriesMatch() {
  assert.match(worker, /where article_id=\? order by id desc limit \?/i,
    'Worker first-page query must retain the tested article filter and descending id order');
  assert.match(worker, /where article_id=\? and id<\? order by id desc limit \?/i,
    'Worker cursor query must retain the tested article filter and descending id order');
}

function assertPaginationPlan(db) {
  for (const query of [firstPageQuery, cursorPageQuery]) {
    const bindings = query === firstPageQuery ? [42, 20] : [42, 999999, 20];
    const plan = db.prepare('EXPLAIN QUERY PLAN ' + query).all(...bindings);
    const detail = plan.map(x => x.detail).join(' | ');
    assert.match(detail, /comments_by_article/);
    assert.doesNotMatch(detail, /USE TEMP B-TREE FOR ORDER BY/i);
  }
}

test('production comments endpoint SQL matches the query-plan fixtures', () => {
  assertProductionQueriesMatch();
});

test('fresh D1 schema uses the existing article index for both comment pagination shapes', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(schema);
    assertPaginationPlan(db);
  } finally {
    db.close();
  }
});

test('legacy D1 schema also paginates comments without a temporary sort', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(legacySchema);
    assertPaginationPlan(db);
  } finally {
    db.close();
  }
});

const communityTopQuery = 'SELECT a.id,a.kind,a.title,a.anime_id,a.created,substr(a.body,1,160) excerpt,COUNT(c.id) comments FROM articles a LEFT JOIN comments c ON c.article_id=a.id GROUP BY a.id ORDER BY comments DESC,a.id DESC LIMIT 4';

test('community summary most-discussed query uses the comments-by-article index',()=>{
  const db=new DatabaseSync(':memory:');
  try{
    db.exec(schema);
    const plan=db.prepare('EXPLAIN QUERY PLAN '+communityTopQuery).all();
    const detail=plan.map(x=>x.detail).join(' | ');
    assert.match(detail,/comments_by_article/);
    assert.match(worker,/COUNT\(c\.id\) comments FROM articles a LEFT JOIN comments c ON c\.article_id=a\.id GROUP BY a\.id/i);
  }finally{db.close()}
});
