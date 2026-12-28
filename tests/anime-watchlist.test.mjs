import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html=fs.readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
test('anime detail pages expose a local watchlist action and dedicated route',()=>{
  assert.match(html,/<a href="#\/watchlist">Watchlist<\/a>/);
  assert.match(html,/id="watchSave"/);
  assert.match(html,/watchlist:pgWatchlist/);
  assert.match(html,/Add to watchlist/);
});
test('watchlist supports statuses, search, ratings, private notes and removal',()=>{
  for(const status of ['Plan to watch','Watching','Completed','On hold','Dropped'])assert.ok(html.includes(status));
  assert.match(html,/id="watchSearch"/);
  assert.match(html,/id="watchFilter"/);
  assert.match(html,/data-field="rating"/);
  assert.match(html,/data-field="note"/);
  assert.match(html,/data-remove/);
  assert.match(html,/marimoblog\.anime-watchlist\.v1/);
});
test('watchlist stays browser-local and validates cover image origin',()=>{
  assert.match(html,/localStorage\.getItem\(WATCH_KEY\)/);
  assert.match(html,/localStorage\.setItem\(WATCH_KEY/);
  assert.ok(html.includes('anilist\\.co'));
  assert.match(html,/Watchlist stays local until you choose Sync/);
});
test('main application inline JavaScript parses',()=>{
  const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
  const app=scripts.find(x=>x.includes("const WATCH_KEY='marimoblog.anime-watchlist.v1'"));
  assert.ok(app,'application script containing watchlist code exists');
  assert.doesNotThrow(()=>new vm.Script(app));
});

test('watchlist offers opt-in account sync, safe tombstone deletion and account-copy clearing',()=>{
  assert.match(html,/id="watchSync"/);
  assert.match(html,/id="watchSyncStatus"/);
  assert.match(html,/id="watchClearCloud"/);
  assert.match(html,/marimoblog\.anime-watchlist\.synced-user\.v1/);
  assert.match(html,/isDeleted:true/);
  assert.match(html,/async function watchSession\(/);
  assert.match(html,/async function syncWatchlist\(/);
  assert.match(html,/watchRemote\('GET'/);
  assert.match(html,/watchRemote\('POST'/);
  assert.match(html,/watchRemote\('DELETE'/);
  assert.match(html,/Sync across devices/);
  assert.match(html,/removed entries sync as deletions/i);
});
test('Supabase SDK is loaded only when a reader requests account sync',()=>{
  const app=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]).find(x=>x.includes("const WATCH_KEY='marimoblog.anime-watchlist.v1'"));
  assert.ok(app);
  assert.match(app,/function loadWatchSdk\(/);
  assert.match(app,/script\.src='https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2\.121\.0'/);
  assert.match(app,/id="watchSync"/);
});

test('watchlist sync refuses an oversized local/cloud union instead of silently truncating records',()=>{
  assert.match(html,/combined\.length>1500/);
  assert.match(html,/No local data was overwritten/);
  assert.doesNotMatch(html,/function mergeWatchEntries\([\s\S]{0,500}slice\(0,1500\)/);
});
