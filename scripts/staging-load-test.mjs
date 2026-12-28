import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

export const STAGING_API = 'https://marimoblog-api-staging.mukeshfiroda24.workers.dev';
export const READ_ONLY_PATHS = [
  '/api/articles',
  '/api/poll',
  '/api/community/integrations'
];

export function parseArgs(args) {
  const config = {
    runStaging: false,
    visitors: 1000,
    durationSeconds: 900,
    maxInflight: 20,
    help: false
  };
  const numeric = new Map([
    ['--visitors', 'visitors'],
    ['--duration-seconds', 'durationSeconds'],
    ['--max-inflight', 'maxInflight']
  ]);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--run-staging') {
      config.runStaging = true;
    } else if (arg === '--help' || arg === '-h') {
      config.help = true;
    } else if (numeric.has(arg)) {
      const value = Number(args[++i]);
      if (!Number.isSafeInteger(value)) throw new Error(`Invalid numeric value for ${arg}`);
      config[numeric.get(arg)] = value;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  validateConfig(config);
  return config;
}

export function validateConfig(config) {
  if (!Number.isSafeInteger(config.visitors) || config.visitors < 1 || config.visitors > 1000) {
    throw new Error('visitors must be an integer from 1 to 1000');
  }
  if (!Number.isSafeInteger(config.durationSeconds) || config.durationSeconds < 60 || config.durationSeconds > 3600) {
    throw new Error('duration-seconds must be an integer from 60 to 3600');
  }
  if (!Number.isSafeInteger(config.maxInflight) || config.maxInflight < 1 || config.maxInflight > 20) {
    throw new Error('max-inflight must be an integer from 1 to 20');
  }
  return config;
}

function percentile(values, fraction) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Number(sorted[Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1)].toFixed(1));
}

function sleepUntil(target, clock = () => performance.now()) {
  const remaining = target - clock();
  return remaining > 0 ? new Promise(resolve => setTimeout(resolve, remaining)) : Promise.resolve();
}

export async function runLoadTest({
  visitors = 1000,
  durationSeconds = 900,
  maxInflight = 20,
  fetchImpl = globalThis.fetch,
  clock = () => performance.now(),
  waitUntil = sleepUntil
} = {}) {
  validateConfig({ visitors, durationSeconds, maxInflight });
  if (typeof fetchImpl !== 'function') throw new Error('A Fetch-compatible implementation is required');

  const startedAt = clock();
  const records = [];
  let nextVisitor = 0;
  const workers = Array.from({ length: Math.min(maxInflight, visitors) }, async () => {
    while (true) {
      const visitor = nextVisitor++;
      if (visitor >= visitors) return;
      await waitUntil(startedAt + (visitor / visitors) * durationSeconds * 1000, clock);
      for (const path of READ_ONLY_PATHS) {
        const requestStarted = clock();
        try {
          const response = await fetchImpl(new URL(path, STAGING_API), {
            method: 'GET',
            headers: { accept: 'application/json' },
            cache: 'no-store',
            signal: AbortSignal.timeout(10000)
          });
          const body = await response.text();
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          JSON.parse(body);
          records.push({ path, ok: true, latencyMs: clock() - requestStarted });
        } catch (error) {
          records.push({ path, ok: false, latencyMs: clock() - requestStarted, error: String(error?.message || error) });
        }
      }
    }
  });

  await Promise.all(workers);
  const elapsedSeconds = Math.max(0.001, (clock() - startedAt) / 1000);
  const successful = records.filter(record => record.ok);
  const failed = records.filter(record => !record.ok);
  const endpoints = Object.fromEntries(READ_ONLY_PATHS.map(path => {
    const rows = records.filter(record => record.path === path);
    return [path, {
      requests: rows.length,
      succeeded: rows.filter(record => record.ok).length,
      failed: rows.filter(record => !record.ok).length,
      p50_ms: percentile(rows.map(record => record.latencyMs), 0.50),
      p95_ms: percentile(rows.map(record => record.latencyMs), 0.95),
      p99_ms: percentile(rows.map(record => record.latencyMs), 0.99)
    }];
  }));

  return {
    target: STAGING_API,
    mode: 'read-only GET; no login, writes, comments, votes, analytics events, or publishing',
    virtual_visitors: visitors,
    requests_expected: visitors * READ_ONLY_PATHS.length,
    requests_completed: records.length,
    succeeded: successful.length,
    failed: failed.length,
    elapsed_seconds: Number(elapsedSeconds.toFixed(1)),
    achieved_requests_per_second: Number((records.length / elapsedSeconds).toFixed(2)),
    max_inflight_workers: Math.min(maxInflight, visitors),
    latency_ms: {
      p50: percentile(records.map(record => record.latencyMs), 0.50),
      p95: percentile(records.map(record => record.latencyMs), 0.95),
      p99: percentile(records.map(record => record.latencyMs), 0.99)
    },
    endpoints,
    errors: failed.slice(0, 20)
  };
}

async function main() {
  const config = parseArgs(process.argv.slice(2));
  if (config.help) {
    process.stdout.write('Read-only staging load test\n\nnode scripts/staging-load-test.mjs [--run-staging] [--visitors 1000] [--duration-seconds 900] [--max-inflight 20]\n\nWithout --run-staging this prints the plan only. The target is hard-pinned to the staging Worker.\n');
    return;
  }
  if (!config.runStaging) {
    process.stdout.write(JSON.stringify({
      mode: 'dry-run; no requests sent',
      target: STAGING_API,
      virtual_visitors: config.visitors,
      duration_seconds: config.durationSeconds,
      max_inflight_workers: config.maxInflight,
      expected_read_only_requests: config.visitors * READ_ONLY_PATHS.length,
      endpoints: READ_ONLY_PATHS
    }, null, 2) + '\n');
    return;
  }
  const result = await runLoadTest(config);
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  if (result.failed > 0) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    process.stderr.write(`Load test aborted: ${error.message}\n`);
    process.exitCode = 1;
  });
}
