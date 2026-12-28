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
  assert.match(html,/not uploaded or shared/);
});
test('main application inline JavaScript parses',()=>{
  const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
  const app=scripts.find(x=>x.includes("const WATCH_KEY='marimoblog.anime-watchlist.v1'"));
  assert.ok(app,'application script containing watchlist code exists');
  assert.doesNotThrow(()=>new vm.Script(app));
});
