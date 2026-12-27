import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../scripts/staging-readonly-load-test.mjs', import.meta.url), 'utf8');

test('load test requires an explicit HTTPS staging hostname', () => {
  assert.ok(source.includes('process.env.STAGING_API_URL'));
  assert.ok(source.includes("base.protocol !== 'https:'"));
  assert.ok(source.includes("hostname.toLowerCase().includes('staging')"));
  assert.ok(source.includes("base.pathname !== '/'"));
  assert.ok(source.includes('Refusing target'));
});

test('load test is constrained to safe GET-only endpoints', () => {
  assert.ok(source.includes("method: 'GET'"));
  assert.ok(source.includes("const endpoints = ['/api/articles', '/api/poll']"));
  assert.ok(source.includes("data !== null && !Array.isArray(data) && typeof data !== 'object'"));
  assert.ok(source.includes('deployed staging Worker returns null when no poll is active'));
  assert.ok(source.includes("redirect: 'error'"));
  assert.doesNotMatch(source, /const endpoints = .*\/api\/export/);
  assert.doesNotMatch(source, /method: 'POST'/);
  assert.doesNotMatch(source, /method: 'DELETE'/);
});

test('load is bounded and reports tail latency and status counts', () => {
  assert.ok(source.includes('concurrency > 20'));
  assert.ok(source.includes('durationSeconds > 120'));
  assert.ok(source.includes('p95:'));
  assert.ok(source.includes('p99:'));
  assert.ok(source.includes('per_endpoint:'));
  assert.ok(source.includes("results.push({ path, status, ms:"));
  assert.ok(source.includes('status_counts:'));
  assert.ok(source.includes('Object.entries(totals.status_counts)'));
  assert.doesNotMatch(source, /Object\.entries\(statuses\)/);
  assert.ok(source.includes('Number(code) < 200 || Number(code) >= 300'));
});
