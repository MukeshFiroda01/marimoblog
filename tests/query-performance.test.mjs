import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';

const root = new URL('../', import.meta.url).pathname;
const schema = fs.readFileSync(root + 'worker/schema.sql', 'utf8');
const migration = fs.readFileSync(root + 'worker/query-performance-migration.sql', 'utf8');

const query = 'SELECT id,name,text,created FROM comments WHERE article_id=? AND id<? ORDER BY id DESC LIMIT ?';

test('fresh D1 schema includes the composite comment pagination index', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  const indexes = db.prepare("PRAGMA index_list('comments')").all().map(x => x.name);
  assert.ok(indexes.includes('comments_by_article_id_desc'));
  const plan = db.prepare('EXPLAIN QUERY PLAN ' + query).all(42, 999999, 20);
  const detail = plan.map(x => x.detail).join(' | ');
  assert.match(detail, /comments_by_article_id_desc/);
  assert.doesNotMatch(detail, /USE TEMP B-TREE FOR ORDER BY/i);
});

test('existing D1 migration is additive, repeatable and preserves comment rows', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE articles(id INTEGER PRIMARY KEY);
    CREATE TABLE comments(id INTEGER PRIMARY KEY, article_id INTEGER, name TEXT, text TEXT, created TEXT);
    CREATE INDEX comments_by_article ON comments(article_id);
    INSERT INTO comments VALUES (1,42,'reader','first','2026-12-27');
    INSERT INTO comments VALUES (2,42,'reader','second','2026-12-27');
  `);
  db.exec(migration);
  db.exec(migration);
  const rows = db.prepare(query).all(42, 999999, 20);
  assert.deepEqual(rows.map(x => x.id), [2, 1]);
  const indexes = db.prepare("PRAGMA index_list('comments')").all().map(x => x.name);
  assert.ok(indexes.includes('comments_by_article'));
  assert.ok(indexes.includes('comments_by_article_id_desc'));
  assert.equal(db.prepare('SELECT count(*) n FROM comments').get().n, 2);
  const plan = db.prepare('EXPLAIN QUERY PLAN ' + query).all(42, 999999, 20);
  const detail = plan.map(x => x.detail).join(' | ');
  assert.match(detail, /comments_by_article_id_desc/);
  assert.doesNotMatch(detail, /USE TEMP B-TREE FOR ORDER BY/i);
});
