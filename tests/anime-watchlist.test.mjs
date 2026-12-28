import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html=fs.readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
const appScript=[...html.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/g)].map(x=>x[1]).find(x=>x.includes("const WATCH_KEY='marimoblog.anime-watchlist.v1'"));
function runWatchHelpers(source,initial=[]){
  const store=new Map([['marimoblog.anime-watchlist.v1',JSON.stringify(initial)]]);
  const context={URL,Map,Set,Number,Date,JSON,localStorage:{getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,value)}};
  vm.runInNewContext(source+'\\nglobalThis.__watchHelpers={watchEntries,putWatchEntries,watchCover};',context);
  return {helpers:context.__watchHelpers,store};
}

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

test('local watchlist sanitizer preserves deletion markers and strips invalid cover URLs',()=>{
  const start=appScript.indexOf("const WATCH_KEY='marimoblog.anime-watchlist.v1'");
  const end=appScript.indexOf("function saveWatchEntry",start);
  const {helpers}=runWatchHelpers(appScript.slice(start,end),[
    {id:11,title:'Valid anime',cover:'https://s4.anilist.co/file/cover.jpg',status:'Watching',rating:9,note:'private',isDeleted:true,updatedAt:'2026-12-28T12:00:00.123Z'},
    {id:12,title:'Unsafe cover',cover:'https://evil.example/cover.jpg',status:'Completed',rating:11,note:'x'.repeat(700)},
    {id:0,title:'Invalid ID',status:'Watching'},
    {id:13,title:'Invalid status',status:'Rewatching'}
  ]);
  const rows=helpers.watchEntries();
  assert.equal(rows.length,2);
  assert.equal(rows[0].isDeleted,true);
  assert.equal(rows[0].cover,'https://s4.anilist.co/file/cover.jpg');
  assert.equal(rows[1].cover,'');
  assert.equal(rows[1].rating,0);
  assert.equal(rows[1].note.length,500);
});
test('watchlist merge selects the newest record, including deletion markers, without truncation',()=>{
  const start=appScript.indexOf('function mergeWatchEntries(');
  const end=appScript.indexOf('\\nasync function syncWatchlist',start);
  assert.ok(start>=0&&end>start);
  const context={Map,Number,Date};
  vm.runInNewContext(appScript.slice(start,end)+'\\nglobalThis.mergeWatchEntries=mergeWatchEntries;',context);
  const merged=context.mergeWatchEntries([
    {id:22,title:'Old device',status:'Watching',updatedAt:'2026-12-27T12:00:00.000Z'},
    {id:22,title:'Removed',status:'Watching',isDeleted:true,updatedAt:'2026-12-28T12:00:00.123Z'},
    ...Array.from({length:1501},(_,i)=>({id:1000+i,title:'Anime '+i,status:'Watching',updatedAt:new Date(1700000000000+i).toISOString()}))
  ]);
  assert.equal(merged.length,1502);
  assert.equal(merged.find(x=>x.id===22).isDeleted,true);
});
