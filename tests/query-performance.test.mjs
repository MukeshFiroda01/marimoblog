import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';

const root = new URL('../', import.meta.url).pathname;
const schema = fs.readFileSync(root + 'worker/schema.sql', 'utf8');
const legacySchema = fs.readFileSync(root + 'tests/fixtures/original-schema.sql', 'utf8');
const query = 'SELECT id,name,text,created FROM comments WHERE article_id=? AND id<? ORDER BY id DESC LIMIT ?';

function assertPaginationPlan(db) {
  const plan = db.prepare('EXPLAIN QUERY PLAN ' + query).all(42, 999999, 20);
  const detail = plan.map(x => x.detail).join(' | ');
  assert.match(detail, /comments_by_article/);
  assert.doesNotMatch(detail, /USE TEMP B-TREE FOR ORDER BY/i);
}

test('fresh D1 schema uses the existing article index for descending comment pagination', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  assertPaginationPlan(db);
});

test('legacy D1 schema also paginates comments without a temporary sort', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(legacySchema);
  assertPaginationPlan(db);
});
