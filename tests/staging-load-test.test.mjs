import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, validateConfig, runLoadTest, READ_ONLY_PATHS, STAGING_API } from '../scripts/staging-load-test.mjs';

test('load-test defaults to a bounded 1,000-visitor staging plan', () => {
  const config = parseArgs([]);
  assert.equal(config.runStaging, false);
  assert.equal(config.visitors, 1000);
  assert.equal(config.durationSeconds, 900);
  assert.equal(config.maxInflight, 20);
  assert.equal(READ_ONLY_PATHS.length, 3);
});

test('load test requires an explicit staging execution flag', () => {
  assert.equal(parseArgs([]).runStaging, false);
  assert.equal(parseArgs(['--run-staging']).runStaging, true);
});

test('load-test rejects unsafe traffic sizes and concurrency', () => {
  assert.throws(() => validateConfig({ visitors: 1001, durationSeconds: 900, maxInflight: 20 }), /visitors/);
  assert.throws(() => validateConfig({ visitors: 10, durationSeconds: 30, maxInflight: 2 }), /duration-seconds/);
  assert.throws(() => validateConfig({ visitors: 10, durationSeconds: 60, maxInflight: 21 }), /max-inflight/);
  assert.throws(() => parseArgs(['--unknown']), /Unknown argument/);
});

test('load test only targets the fixed staging Worker and read-only routes', () => {
  assert.equal(new URL(STAGING_API).hostname, 'marimoblog-api-staging.mukeshfiroda24.workers.dev');
  assert.deepEqual(READ_ONLY_PATHS, ['/api/articles', '/api/poll', '/api/community/integrations']);
  assert.ok(READ_ONLY_PATHS.every(path => !path.includes('vote') && !path.includes('pageview')));
});

test('load runner reports endpoint latency and never sends write methods', async () => {
  let calls = 0;
  const methods = [];
  const result = await runLoadTest({
    visitors: 2,
    durationSeconds: 60,
    maxInflight: 2,
    clock: (() => { let n = 1000; return () => n++; })(),
    waitUntil: async () => {},
    fetchImpl: async (url, options) => {
      calls += 1;
      methods.push(options.method);
      assert.equal(new URL(url).origin, STAGING_API);
      return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true }) };
    }
  });
  assert.equal(calls, 6);
  assert.equal(result.requests_completed, 6);
  assert.equal(result.succeeded, 6);
  assert.equal(result.failed, 0);
  assert.deepEqual(methods, Array(6).fill('GET'));
  assert.equal(result.endpoints['/api/articles'].requests, 2);
  assert.equal(result.endpoints['/api/poll'].requests, 2);
  assert.equal(result.endpoints['/api/community/integrations'].requests, 2);
});
