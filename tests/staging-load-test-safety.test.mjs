import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../scripts/staging-readonly-load-test.mjs', import.meta.url), 'utf8');

test('load test requires an explicit HTTPS staging hostname', () => {
  assert.match(source, /process\.env\.STAGING_API_URL/);
  assert.match(source, /base\.protocol !== 'https:'/);
  assert.match(source, /hostname\.toLowerCase\(\)\.includes\('staging'\)/);
  assert.match(source, /Refusing target/);
  assert.match(source, /base\.pathname !== '\\/'/);
});

test('load test is constrained to safe GET-only endpoints', () => {
  assert.match(source, /method: 'GET'/);
  assert.match(source, /const endpoints = \['\\/api\\/articles', '\\/api\\/poll'\]/);
  assert.match(source, /redirect: 'error'/);
  assert.doesNotMatch(source, /const endpoints = .*\\/api\\/export/);
  assert.doesNotMatch(source, /method: 'POST'/);
  assert.doesNotMatch(source, /method: 'DELETE'/);
});

test('load is bounded and reports tail latency and status counts', () => {
  assert.match(source, /concurrency > 20/);
  assert.match(source, /durationSeconds > 120/);
  assert.match(source, /p95:/);
  assert.match(source, /p99:/);
  assert.match(source, /status_counts:/);
  assert.match(source, /Number\(code\) < 200 \|\| Number\(code\) >= 300/);
});
