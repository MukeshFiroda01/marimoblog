#!/usr/bin/env node
/**
 * Read-only staging smoke/load test for MarimoBlog's public Worker.
 * Safety: HTTPS only, explicit STAGING_API_URL, hostname must contain "staging",
 * and requests are restricted to GET /api/articles and GET /api/poll.
 * Never calls /api/export or any write endpoint.
 */
import { performance } from 'node:perf_hooks';

const raw = process.env.STAGING_API_URL;
if (!raw) throw new Error('Set STAGING_API_URL to the HTTPS staging Worker origin; production is never inferred.');
const base = new URL(raw);
if (base.protocol !== 'https:' || !base.hostname.toLowerCase().includes('staging')) {
  throw new Error('Refusing target: STAGING_API_URL must use HTTPS and a hostname containing "staging".');
}
if (base.pathname !== '/' || base.username || base.password || base.search || base.hash) {
  throw new Error('STAGING_API_URL must be a Worker origin only, without a path, credentials, query parameters or a fragment.');
}
base.pathname = base.pathname.replace(/\/+$/, '');
const concurrency = Number(process.env.VUS || 10);
const durationSeconds = Number(process.env.DURATION_SECONDS || 30);
if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 20) {
  throw new Error('VUS must be an integer from 1 to 20.');
}
if (!Number.isInteger(durationSeconds) || durationSeconds < 5 || durationSeconds > 120) {
  throw new Error('DURATION_SECONDS must be an integer from 5 to 120.');
}

const endpoints = ['/api/articles', '/api/poll'];
const results = [];
const deadline = performance.now() + durationSeconds * 1000;
let sequence = 0;

async function worker(workerId) {
  while (performance.now() < deadline) {
    const path = endpoints[sequence++ % endpoints.length];
    const started = performance.now();
    let status = 0, error = '';
    try {
      const response = await fetch(new URL(base.origin + path), {
        method: 'GET',
        redirect: 'error',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(10000)
      });
      status = response.status;
      const body = await response.text();
      if (response.ok && path === '/api/articles') {
        const data = JSON.parse(body);
        if (!Array.isArray(data)) throw new Error('Unexpected /api/articles response shape.');
      } else if (response.ok && path === '/api/poll') {
        // The deployed staging Worker returns null when no poll is active;
        // other supported poll implementations may return a collection. Reject primitives.
        const data = JSON.parse(body);
        if (data !== null && !Array.isArray(data) && typeof data !== 'object') {
          throw new Error('Unexpected /api/poll response shape.');
        }
      }
    } catch (err) {
      error = String(err?.name || err?.message || 'request_error').slice(0, 120);
    }
    results.push({ path, status, ms: performance.now() - started, error, workerId });
  }
}

console.log(`Target: ${base.origin}${base.pathname || '/'} (GET-only staging test)`);
console.log(`Load: ${concurrency} virtual users for up to ${durationSeconds}s; request timeout 10s.`);
const wallStart = performance.now();
await Promise.all(Array.from({ length: concurrency }, (_, i) => worker(i + 1)));
const elapsed = (performance.now() - wallStart) / 1000;
const summarize = items => {
  const latencies = items.map(x => x.ms).sort((a, b) => a - b);
  const percentile = p => latencies.length ? latencies[Math.min(latencies.length - 1, Math.ceil(p * latencies.length) - 1)] : 0;
  const statuses = {};
  for (const item of items) {
    const key = item.status ? String(item.status) : 'network_error';
    statuses[key] = (statuses[key] || 0) + 1;
  }
  return {
    requests: items.length,
    requests_per_second: Number((items.length / elapsed).toFixed(2)),
    latency_ms: {
      p50: Number(percentile(0.50).toFixed(1)),
      p95: Number(percentile(0.95).toFixed(1)),
      p99: Number(percentile(0.99).toFixed(1)),
      max: Number((latencies.at(-1) || 0).toFixed(1))
    },
    status_counts: statuses,
    network_or_shape_errors: items.filter(x => x.error).length
  };
};
const totals = summarize(results);
const summary = {
  target: base.origin + base.pathname,
  method: 'GET only',
  elapsed_seconds: Number(elapsed.toFixed(2)),
  virtual_users: concurrency,
  ...totals,
  per_endpoint: Object.fromEntries(endpoints.map(path => [
    path,
    summarize(results.filter(item => item.path === path))
  ]))
};
const errors = results.filter(x => x.error);
console.log(JSON.stringify(summary, null, 2));
if (errors.length || Object.entries(totals.status_counts).some(([code]) => code === 'network_error' || Number(code) < 200 || Number(code) >= 300)) {
  process.exitCode = 1;
}
