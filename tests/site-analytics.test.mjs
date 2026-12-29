import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

const page = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');

test('SPA route changes send bounded page-view events only for supported public routes', () => {
  assert.match(page, /async function trackPageView\(h,a\)/);
  assert.match(page, /api\('\/analytics\/pageview'/);
  assert.match(page, /lastTrackedPageView/);
  assert.match(page, /referrerHost=ref\.hostname\.toLowerCase\(\)/);
  assert.match(page, /content_id:contentId/);
  assert.match(page, /session_id:activeAnalyticsSession/);
  assert.match(page, /activeAnalyticsReady=true/);
  assert.match(page, /if\(!current\.ready\|\|current\.progress<25/);
  assert.match(page, /function startArticleEngagement\(id\)/);
  assert.match(page, /function flushArticleEngagement\(\)/);
  assert.match(page, /progress_bucket:current\.progress/);
  assert.match(page, /duration_seconds:seconds/);
  assert.match(page, /function updateArticleVisibility\(\)/);
  assert.match(page, /visibilitychange/);
  assert.match(page, /current\.activeMs/);
  assert.match(page, /keepalive:true/);
  assert.match(page, /id="articleContent"/);
  assert.match(page, /\['article','anime'\]\.includes\(route\)/);
  assert.match(page, /if\(!route\)return/);
  assert.match(page, /trackPageView\(h,a\)/);
  assert.ok(page.includes('Analytics notice: a random 5% browser sample estimates page views, referring-site hostnames and coarse article-reading depth/time.'));
  assert.match(page, /Estimates are scaled by 20/);
  assert.match(page, /function shouldTrackAnalytics\(\)/);
  assert.match(page, /crypto\.getRandomValues\(bytes\)/);
  assert.match(page, /return Number\(sample\)<5/);
  assert.match(page, /catch\{return false\}/);
  assert.match(page, /monthly rotating HMAC of the request IP/);
  assert.match(page, /[Rr]aw IP addresses and full referrer URLs are not stored/);
  const inline = [...page.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
    .map(match => match[1]).filter(Boolean);
  assert.ok(inline.length);
  assert.doesNotThrow(() => new Script(inline.at(-1)));
});
